import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Cpu,
  Eye,
  Globe,
  Loader2,
  Lock,
  Mic,
  Moon,
  MoveVertical,
  RefreshCw,
  RotateCw,
  SlidersHorizontal,
  Sun,
  Volume2,
  X,
  ZoomIn,
} from 'lucide-react';
import {
  clampMagnifierScale,
  DEFAULT_ACCESSIBILITY_SETTINGS,
  detectEyeTrackingPlatform,
  mergeAccessibilitySettings,
  resolveSensitivityThresholds,
} from '../../shared/accessibility';
import {
  deriveLegacyReadingStyle,
  resolveReaderConfiguration,
  resolveSwipePageAction,
} from '../../shared/readingStyles';
import {
  formatRecrawlResetCountdown,
  getPaidTierDisplayName,
  isPaidTierEligible,
} from '../../shared/recrawlPolicy';
import {
  LANGUAGE_LABELS,
  TRANSLATION_STYLE_LABELS,
  type AccessibilitySettings,
  type ApiConnectionMode,
  type AutoScrollSpeed,
  type BookSummary,
  type DyslexiaFontChoice,
  type EyeTrackingDirectionMode,
  type EyeTrackingInputMode,
  type EyeTrackingSensitivity,
  type GlossaryTapSensitivity,
  type HighlightHoldSensitivity,
  type LanguageCode,
  type PageTurnDirection,
  type PaidTierId,
  type ParagraphSpacing,
  type ProviderDescriptor,
  type ReaderLayoutMode,
  type ReaderPopupSensitivity,
  type ReaderTheme,
  type ReadingWidth,
  type RecrawlQuotaStatus,
  type ScrollBehaviorPreference,
  type TextDirectionPreference,
  type TranslationDisplayMode,
  type TranslationStyle,
  type UserSettings,
} from '../../shared/types';
import { api } from '../services/api';
import { NavigationDiagram } from './NavigationDiagrams';
import type { AppRoute } from './TopBar';

export type ReaderPopupTab = 'display' | 'reading' | 'playback' | 'translation';

interface ReaderSettingsPopupProps {
  isOpen: boolean;
  initialTab?: ReaderPopupTab;
  onClose: () => void;
  bookTitle?: string;
  percentComplete?: number;
  books: BookSummary[];
  activeBookId: string | null;
  activeChapterId: string | null;
  chaptersMeta: BookSummary['chaptersMeta'];
  prevChapter: BookSummary['chaptersMeta'][number] | null;
  nextChapter: BookSummary['chaptersMeta'][number] | null;
  displayMode: TranslationDisplayMode;
  targetLanguage: LanguageCode;
  style: TranslationStyle;
  settings: UserSettings;
  chapterSourceUrl?: string | null;
  recrawlQuota?: RecrawlQuotaStatus | null;
  paidTier?: PaidTierId;
  unlimitedTokens?: boolean;
  focusMode?: boolean;
  onToggleFocusMode?: () => void;
  onUpdateSettings: (patch: Partial<UserSettings>) => Promise<void>;
  onChangeDisplayMode: (mode: TranslationDisplayMode) => void;
  onChangeTargetLanguage: (lang: LanguageCode) => void;
  onChangeStyle: (style: TranslationStyle) => void;
  onSelectChapter: (bookId: string, chapterId: string) => void;
  onOpenChapterSidebar: () => void;
  onNavigate: (route: AppRoute) => void;
  onOpenImport: () => void;
  onRecrawlPage?: (sourceUrl?: string) => Promise<void>;
  onRetranslate?: (scope: 'chapter' | 'book') => Promise<void>;
}

const TABS: Array<{ id: ReaderPopupTab; label: string }> = [
  { id: 'display', label: 'Display' },
  { id: 'reading', label: 'Reading' },
  { id: 'playback', label: 'Auto & Voice' },
  { id: 'translation', label: 'Translation' },
];

export function ReaderSettingsPopup({
  isOpen,
  initialTab = 'display',
  onClose,
  bookTitle,
  percentComplete = 0,
  displayMode,
  targetLanguage,
  style,
  settings,
  chapterSourceUrl = null,
  recrawlQuota = null,
  paidTier = 'free',
  unlimitedTokens = false,
  focusMode = false,
  onToggleFocusMode,
  onUpdateSettings,
  onChangeDisplayMode,
  onChangeTargetLanguage,
  onChangeStyle,
  onNavigate,
  onRecrawlPage,
  onRetranslate,
}: ReaderSettingsPopupProps) {
  const [activeTab, setActiveTab] = useState<ReaderPopupTab>(initialTab);
  const [availableVoices, setAvailableVoices] = useState<string[]>([]);
  const [recrawlUrlInput, setRecrawlUrlInput] = useState(chapterSourceUrl || '');
  const [recrawling, setRecrawling] = useState(false);
  const wasOpenRef = useRef(false);
  const swipeTestOriginRef = useRef<{ x: number; y: number } | null>(null);
  const [swipeTestFeedback, setSwipeTestFeedback] = useState<string>(
    'Drag across this pad to test your active swipe gesture.'
  );
  const [recrawlFeedback, setRecrawlFeedback] = useState<{
    tone: 'ok' | 'err';
    message: string;
  } | null>(null);

  const [retranslatingScope, setRetranslatingScope] = useState<'chapter' | 'book' | null>(null);
  const [retranslateFeedback, setRetranslateFeedback] = useState<{
    tone: 'ok' | 'err';
    requiresPaidTier?: boolean;
    message: string;
  } | null>(null);

  const [providers, setProviders] = useState<ProviderDescriptor[]>([]);
  const [providersLoading, setProvidersLoading] = useState(false);
  const [testingConn, setTestingConn] = useState(false);
  const [connResult, setConnResult] = useState<{
    ok: boolean;
    message: string;
    latencyMs: number;
  } | null>(null);

  useEffect(() => {
    const justOpened = isOpen && !wasOpenRef.current;
    wasOpenRef.current = isOpen;
    if (justOpened) {
      setActiveTab(initialTab);
      setRecrawlUrlInput(chapterSourceUrl || '');
      setRecrawlFeedback(null);
      setRetranslateFeedback(null);
      setConnResult(null);
      setProvidersLoading(true);
      void api
        .getProviders()
        .then((res) => setProviders(res.providers))
        .catch(() => setProviders([]))
        .finally(() => setProvidersLoading(false));
    }
  }, [isOpen, initialTab, chapterSourceUrl]);

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const readVoices = () => {
      const names = Array.from(
        new Set(
          window.speechSynthesis
            .getVoices()
            .map((v) => v.name)
            .filter(Boolean)
        )
      );
      setAvailableVoices(names);
    };
    readVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', readVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', readVoices);
    };
  }, []);

  useEffect(() => {
    if (isOpen && chapterSourceUrl && !recrawlUrlInput) {
      setRecrawlUrlInput(chapterSourceUrl);
    }
  }, [isOpen, chapterSourceUrl, recrawlUrlInput]);

  const eyePlatform = useMemo(
    () =>
      detectEyeTrackingPlatform(
        typeof navigator !== 'undefined' ? navigator.userAgent : '',
        typeof navigator !== 'undefined' ? navigator.maxTouchPoints ?? 0 : 0
      ),
    []
  );

  // Lock background reader scroll completely while Reader Options popup is open
  useEffect(() => {
    if (!isOpen || typeof document === 'undefined' || typeof window === 'undefined') return;
    const scrollY = window.scrollY;
    const prevPosition = document.body.style.position;
    const prevTop = document.body.style.top;
    const prevLeft = document.body.style.left;
    const prevRight = document.body.style.right;
    const prevWidth = document.body.style.width;
    const prevOverflow = document.body.style.overflow;

    document.body.style.position = 'fixed';
    document.body.style.top = `-${scrollY}px`;
    document.body.style.left = '0';
    document.body.style.right = '0';
    document.body.style.width = '100%';
    document.body.style.overflow = 'hidden';

    return () => {
      document.body.style.position = prevPosition;
      document.body.style.top = prevTop;
      document.body.style.left = prevLeft;
      document.body.style.right = prevRight;
      document.body.style.width = prevWidth;
      document.body.style.overflow = prevOverflow;
      window.scrollTo(0, scrollY);
    };
  }, [isOpen]);

  const accessibilityState = useMemo(
    () => mergeAccessibilitySettings(settings.accessibility ?? DEFAULT_ACCESSIBILITY_SETTINGS),
    [settings.accessibility]
  );
  const sensitivityThresholds = useMemo(
    () => resolveSensitivityThresholds(accessibilityState),
    [accessibilityState]
  );

  const patchAccessibility = (patch: Partial<AccessibilitySettings>) => {
    const next = mergeAccessibilitySettings({
      ...accessibilityState,
      ...patch,
      preset: patch.preset ?? accessibilityState.preset,
    });
    void onUpdateSettings({ accessibility: next });
  };

  if (!isOpen) return null;

  const isUnlimitedStaff = Boolean(unlimitedTokens || recrawlQuota?.unlimited);
  const hasPaidTier = isPaidTierEligible(paidTier, isUnlimitedStaff);
  const tierLabel = isUnlimitedStaff ? 'Unlimited (Staff)' : getPaidTierDisplayName(paidTier);
  const recrawlRemaining = recrawlQuota?.remaining ?? 3;
  const recrawlLimit = recrawlQuota?.limit ?? 3;
  const recrawlWindowHours = recrawlQuota?.windowHours ?? 6;
  const recrawlExhausted = isUnlimitedStaff ? false : recrawlQuota ? !recrawlQuota.allowed : false;

  const handleRecrawlSubmit = async () => {
    if (!onRecrawlPage || recrawling) return;
    const trimmedUrl = recrawlUrlInput.trim();
    if (!trimmedUrl && !chapterSourceUrl) {
      setRecrawlFeedback({
        tone: 'err',
        message: 'Enter a public chapter URL to recrawl this page.',
      });
      return;
    }
    if (recrawlExhausted) {
      setRecrawlFeedback({
        tone: 'err',
        message: recrawlQuota?.resetAt
          ? `Recrawl limit reached (${recrawlLimit} per ${recrawlWindowHours}h). Resets in ${formatRecrawlResetCountdown(recrawlQuota.resetAt)}.`
          : `Recrawl limit reached (${recrawlLimit} per ${recrawlWindowHours}h).`,
      });
      return;
    }
    setRecrawling(true);
    setRecrawlFeedback(null);
    try {
      await onRecrawlPage(trimmedUrl || undefined);
      setRecrawlFeedback({
        tone: 'ok',
        message: 'Page recrawled and updated from source.',
      });
    } catch (err) {
      setRecrawlFeedback({
        tone: 'err',
        message: err instanceof Error ? err.message : 'Failed to recrawl page.',
      });
    } finally {
      setRecrawling(false);
    }
  };

  const handleRetranslateAction = async (scope: 'chapter' | 'book') => {
    if (!onRetranslate || retranslatingScope) return;
    if (!hasPaidTier) {
      setRetranslateFeedback({
        tone: 'err',
        requiresPaidTier: true,
        message: `Retranslating a ${scope === 'book' ? 'book' : 'page'} requires an active Paid Tier (Free Tier is currently active).`,
      });
      return;
    }
    setRetranslatingScope(scope);
    setRetranslateFeedback(null);
    try {
      await onRetranslate(scope);
      setRetranslateFeedback({
        tone: 'ok',
        message:
          scope === 'book'
            ? 'Full book retranslated cleanly.'
            : 'Current page retranslated cleanly.',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Retranslation failed.';
      setRetranslateFeedback({
        tone: 'err',
        requiresPaidTier: !hasPaidTier || msg.toLowerCase().includes('paid tier'),
        message: msg,
      });
    } finally {
      setRetranslatingScope(null);
    }
  };

  const handleTestEngineConnection = async () => {
    setTestingConn(true);
    setConnResult(null);
    try {
      const res = await api.testProviderConnection(settings.activeProviderId);
      setConnResult({ ok: res.ok, message: res.message, latencyMs: res.latencyMs });
    } catch (err) {
      setConnResult({
        ok: false,
        message: err instanceof Error ? err.message : 'Connection test failed.',
        latencyMs: 0,
      });
    } finally {
      setTestingConn(false);
    }
  };

  const selectedProvider = providers.find((p) => p.id === settings.activeProviderId) ?? null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Reading settings and navigation"
      data-testid="reader-settings-popup"
      onClick={onClose}
      onWheel={(e) => {
        if (e.target === e.currentTarget) e.preventDefault();
      }}
      onTouchMove={(e) => {
        if (e.target === e.currentTarget) e.preventDefault();
      }}
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/25 p-0 sm:p-3 overscroll-none"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex w-full max-w-xl h-[36dvh] max-h-[38dvh] min-h-[240px] sm:h-[38dvh] sm:max-h-[40dvh] flex-col rounded-t-2xl sm:rounded-2xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] pb-[env(safe-area-inset-bottom)] shadow-2xl overflow-hidden overscroll-contain"
      >
        <div className="mx-auto mt-1.5 h-1 w-9 rounded-full bg-[#D6CEBE] dark:bg-[#3A3F4B] sm:hidden shrink-0" />

        {/* Header + Category Tab Bar */}
        <div className="border-b border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] px-3.5 sm:px-4 pt-2 pb-2 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0 flex items-center gap-2">
              <SlidersHorizontal
                className="h-3.5 w-3.5 text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD] shrink-0"
                aria-hidden="true"
              />
              <span className="font-reading text-sm font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] shrink-0">
                Reader Options
              </span>
              {bookTitle && (
                <span className="text-[11px] text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95] truncate tabular-nums">
                  · {bookTitle} ({percentComplete}%)
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close reading settings"
              className="rounded-lg p-1.5 text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95] hover:bg-[#F3EFE8] sepia:hover:bg-[#EADFC6] dark:hover:bg-[#22252B] cursor-pointer shrink-0"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div
            role="tablist"
            aria-label="Reader option categories"
            className="mt-2 grid grid-cols-4 gap-1 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] p-0.5"
          >
            {TABS.map((tab) => {
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  id={`reader-tab-${tab.id}`}
                  role="tab"
                  type="button"
                  aria-selected={selected}
                  aria-controls={`reader-tabpanel-${tab.id}`}
                  data-testid={`settings-tab-${tab.id}`}
                  onClick={() => setActiveTab(tab.id)}
                  className={`rounded-md px-1 sm:px-2 py-1 text-[10px] min-[375px]:text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    selected
                      ? 'bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#2563EB] text-white'
                      : 'text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95] hover:text-[#1C1917] dark:hover:text-[#ECEAE4]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Active Tab Content */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-3 sm:p-4">
          {/* TAB 1: DISPLAY */}
          {activeTab === 'display' && (
            <section
              id="reader-tabpanel-display"
              role="tabpanel"
              aria-labelledby="reader-tab-display"
              className="space-y-4"
            >
              <div>
                <span className="block text-xs font-medium text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95] mb-1.5">
                  Paper Theme
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {(['light', 'sepia', 'dark'] as ReaderTheme[]).map((theme) => (
                    <button
                      key={theme}
                      type="button"
                      onClick={() => void onUpdateSettings({ theme })}
                      aria-pressed={settings.theme === theme}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-lg border py-2 text-xs font-medium capitalize cursor-pointer ${
                        settings.theme === theme
                          ? 'border-[#1E3A8A] bg-[#1E3A8A] sepia:border-[#78350F] sepia:bg-[#78350F] dark:border-[#2563EB] dark:bg-[#2563EB] text-white'
                          : 'border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]'
                      }`}
                    >
                      {theme === 'light' ? (
                        <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : theme === 'sepia' ? (
                        <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>{theme}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="block text-xs font-medium text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95] mb-1.5">
                  Reading Typeface &amp; Focus Fonts
                </span>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {(
                    [
                      { id: 'serif', label: 'Book Serif', sample: 'Aa · Serif', fontKind: 'base-serif', previewClass: 'font-reading' },
                      { id: 'sans', label: 'Clean Sans', sample: 'Aa · Sans', fontKind: 'base-sans', previewClass: 'font-ui' },
                      { id: 'lexend', label: 'Lexend (Focus)', sample: 'Aa · Focus', fontKind: 'lexend', previewClass: 'a11y-font-lexend' },
                      { id: 'atkinson', label: 'Atkinson Legible', sample: 'Aa · Il1 O0', fontKind: 'atkinson', previewClass: 'a11y-font-atkinson' },
                      { id: 'opendyslexic-fallback', label: 'Dyslexia-Friendly', sample: 'Aa · Weighted', fontKind: 'opendyslexic-fallback', previewClass: 'a11y-font-opendyslexic' },
                    ] as Array<{
                      id: string;
                      label: string;
                      sample: string;
                      fontKind: 'base-serif' | 'base-sans' | DyslexiaFontChoice;
                      previewClass: string;
                    }>
                  ).map((opt) => {
                    const active =
                      opt.fontKind === 'base-serif'
                        ? accessibilityState.dyslexiaFont === 'default' && settings.fontFamily === 'serif'
                        : opt.fontKind === 'base-sans'
                          ? accessibilityState.dyslexiaFont === 'default' && settings.fontFamily === 'sans'
                          : accessibilityState.dyslexiaFont === opt.fontKind;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={active}
                        data-testid={`popup-font-${opt.id}`}
                        onClick={() => {
                          if (opt.fontKind === 'base-serif') {
                            void onUpdateSettings({
                              fontFamily: 'serif',
                              accessibility: mergeAccessibilitySettings({
                                ...accessibilityState,
                                dyslexiaFont: 'default',
                              }),
                            });
                          } else if (opt.fontKind === 'base-sans') {
                            void onUpdateSettings({
                              fontFamily: 'sans',
                              accessibility: mergeAccessibilitySettings({
                                ...accessibilityState,
                                dyslexiaFont: 'default',
                              }),
                            });
                          } else {
                            patchAccessibility({ dyslexiaFont: opt.fontKind });
                          }
                        }}
                        className={`min-h-[44px] sm:min-h-0 rounded-lg border px-2.5 py-1.5 text-left cursor-pointer ${opt.previewClass} ${
                          active
                            ? 'border-[#1E3A8A] bg-[#1E3A8A] sepia:border-[#78350F] sepia:bg-[#78350F] dark:border-[#2563EB] dark:bg-[#2563EB] text-white'
                            : 'border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]'
                        }`}
                      >
                        <span className="block text-xs font-medium leading-tight">{opt.label}</span>
                        <span className={`block text-[10px] leading-tight mt-0.5 ${active ? 'text-white/85' : 'text-[#57534E] dark:text-[#A19E95]'}`}>
                          {opt.sample}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                  <label htmlFor="popup-font-size">Font Size</label>
                  <span className="font-code tabular-nums">{settings.fontSize}px</span>
                </div>
                <div className="mt-1.5 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      void onUpdateSettings({ fontSize: Math.max(15, settings.fontSize - 1) })
                    }
                    aria-label="Decrease font size"
                    className="rounded-md border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-3 py-1.5 text-xs font-medium cursor-pointer"
                  >
                    A-
                  </button>
                  <input
                    id="popup-font-size"
                    type="range"
                    min={15}
                    max={26}
                    step={1}
                    value={settings.fontSize}
                    onChange={(e) => void onUpdateSettings({ fontSize: Number(e.target.value) })}
                    className="w-full accent-[#1E3A8A] sepia:accent-[#78350F] dark:accent-[#60A5FA]"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      void onUpdateSettings({ fontSize: Math.min(26, settings.fontSize + 1) })
                    }
                    aria-label="Increase font size"
                    className="rounded-md border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-3 py-1.5 text-xs font-medium cursor-pointer"
                  >
                    A+
                  </button>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                  <label htmlFor="popup-line-height">Line Spacing</label>
                  <span className="font-code tabular-nums">{settings.lineHeight.toFixed(2)}</span>
                </div>
                <input
                  id="popup-line-height"
                  type="range"
                  min={1.4}
                  max={2.2}
                  step={0.05}
                  value={settings.lineHeight}
                  onChange={(e) => void onUpdateSettings({ lineHeight: Number(e.target.value) })}
                  className="mt-2.5 w-full accent-[#1E3A8A] sepia:accent-[#78350F] dark:accent-[#60A5FA]"
                />
              </div>

              <div>
                <span className="block text-xs text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                  Paragraph Spacing
                </span>
                <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'compact', label: 'Compact' },
                      { id: 'comfortable', label: 'Comfortable' },
                      { id: 'relaxed', label: 'Relaxed' },
                    ] as Array<{ id: ParagraphSpacing; label: string }>
                  ).map((sp) => (
                    <button
                      key={sp.id}
                      type="button"
                      aria-pressed={settings.paragraphSpacing === sp.id}
                      onClick={() => void onUpdateSettings({ paragraphSpacing: sp.id })}
                      className={`rounded-lg border py-1.5 text-xs font-medium cursor-pointer ${
                        settings.paragraphSpacing === sp.id
                          ? 'border-[#1E3A8A] bg-[#1E3A8A] sepia:border-[#78350F] sepia:bg-[#78350F] dark:border-[#2563EB] dark:bg-[#2563EB] text-white'
                          : 'border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]'
                      }`}
                    >
                      {sp.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="block text-xs text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                  Reading Column Width
                </span>
                <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                  {(['narrow', 'standard', 'wide'] as ReadingWidth[]).map((width) => (
                    <button
                      key={width}
                      type="button"
                      aria-pressed={settings.readingWidth === width}
                      data-testid={`popup-reading-width-${width}`}
                      onClick={() => void onUpdateSettings({ readingWidth: width })}
                      className={`rounded-lg border py-1.5 text-xs font-medium capitalize cursor-pointer ${
                        settings.readingWidth === width
                          ? 'border-[#1E3A8A] bg-[#1E3A8A] sepia:border-[#78350F] sepia:bg-[#78350F] dark:border-[#2563EB] dark:bg-[#2563EB] text-white'
                          : 'border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]'
                      }`}
                    >
                      {width}
                    </button>
                  ))}
                </div>
              </div>

              {/* Dyslexia & Focus Accessibility Options */}
              <div className="border-t border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] pt-3 space-y-2">
                <span className="block text-xs font-medium text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                  Dyslexia &amp; Focus Accessibility
                </span>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 text-xs">
                  <label className="flex items-center justify-between gap-2 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-3 py-2 cursor-pointer">
                    <span className="font-medium">Dyslexia Spacing &amp; Left-Align</span>
                    <input
                      type="checkbox"
                      data-testid="popup-dyslexia-spacing-toggle"
                      checked={
                        accessibilityState.forceLeftAlign && accessibilityState.letterSpacingEm > 0
                      }
                      onChange={(e) =>
                        patchAccessibility({
                          forceLeftAlign: e.target.checked,
                          letterSpacingEm: e.target.checked ? 0.05 : 0,
                          wordSpacingEm: e.target.checked ? 0.14 : 0,
                          dyslexiaFont:
                            e.target.checked && accessibilityState.dyslexiaFont === 'default'
                              ? 'atkinson'
                              : accessibilityState.dyslexiaFont,
                        })
                      }
                      className="h-4 w-4 rounded border-[#D6CEBE] text-[#1E3A8A]"
                    />
                  </label>

                  <label className="flex items-center justify-between gap-2 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-3 py-2 cursor-pointer">
                    <span className="font-medium">Reading Focus Ruler</span>
                    <input
                      type="checkbox"
                      data-testid="popup-reading-ruler-toggle"
                      checked={accessibilityState.readingRulerEnabled}
                      onChange={(e) => patchAccessibility({ readingRulerEnabled: e.target.checked })}
                      className="h-4 w-4 rounded border-[#D6CEBE] text-[#1E3A8A]"
                    />
                  </label>

                  <label className="flex items-center justify-between gap-2 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-3 py-2 cursor-pointer">
                    <span className="font-medium">Dim Surrounding Paragraphs</span>
                    <input
                      type="checkbox"
                      data-testid="popup-dim-paragraphs-toggle"
                      checked={accessibilityState.dimSurroundingParagraphs}
                      onChange={(e) =>
                        patchAccessibility({ dimSurroundingParagraphs: e.target.checked })
                      }
                      className="h-4 w-4 rounded border-[#D6CEBE] text-[#1E3A8A]"
                    />
                  </label>

                  <label className="flex items-center justify-between gap-2 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-3 py-2 cursor-pointer">
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <ZoomIn className="h-3.5 w-3.5 text-[#1E3A8A] dark:text-[#93C5FD]" aria-hidden="true" />
                      <span>Magnifier Lens ({clampMagnifierScale(accessibilityState.magnifierScale).toFixed(2)}×)</span>
                    </span>
                    <input
                      type="checkbox"
                      data-testid="popup-magnifier-toggle"
                      checked={accessibilityState.magnifierEnabled}
                      onChange={(e) => patchAccessibility({ magnifierEnabled: e.target.checked })}
                      className="h-4 w-4 rounded border-[#D6CEBE] text-[#1E3A8A]"
                    />
                  </label>
                </div>
              </div>
            </section>
          )}

          {/* TAB 2: READING */}
          {activeTab === 'reading' && (() => {
            const resolved = resolveReaderConfiguration(settings);

            const updateDecoupledReader = (patch: {
              readerLayoutMode?: ReaderLayoutMode;
              pageTurnDirection?: PageTurnDirection;
            }) => {
              const nextLayout = patch.readerLayoutMode ?? resolved.layoutMode;
              const nextDir = patch.pageTurnDirection ?? resolved.pageTurnDirection;
              void onUpdateSettings({
                ...patch,
                readerLayoutMode: nextLayout,
                pageTurnDirection: nextDir,
                writingMode: 'horizontal-tb',
                readingStyle: deriveLegacyReadingStyle(nextLayout, nextDir),
              });
            };

            return (
            <section
              id="reader-tabpanel-reading"
              role="tabpanel"
              aria-labelledby="reader-tab-reading"
              className="space-y-4"
            >
              {/* 1. Layout Mode */}
              <div>
                <span className="block text-xs font-medium text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95] mb-1.5">
                  1. Layout Mode
                </span>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {(
                    [
                      {
                        id: 'vertical',
                        label: 'Vertical Scroll',
                        desc: 'Standard chapter flow',
                      },
                      {
                        id: 'infinite-scroll',
                        label: 'Infinite Scroll',
                        desc: 'Auto-appends next chapter',
                      },
                      {
                        id: 'paginated',
                        label: 'Pagination',
                        desc: 'Swipe anywhere on page',
                      },
                    ] as Array<{ id: ReaderLayoutMode; label: string; desc: string }>
                  ).map((opt) => {
                    const active = resolved.layoutMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={active}
                        data-testid={`popup-layout-mode-${opt.id}`}
                        onClick={() => updateDecoupledReader({ readerLayoutMode: opt.id })}
                        className={`flex items-center gap-2.5 rounded-lg border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                          active
                            ? 'border-[#1E3A8A] bg-[#1E3A8A] sepia:border-[#78350F] sepia:bg-[#78350F] dark:border-[#2563EB] dark:bg-[#2563EB] text-white'
                            : 'border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]'
                        }`}
                      >
                        <NavigationDiagram kind={opt.id} active={active} />
                        <span className="min-w-0">
                          <span className="block text-xs font-medium leading-tight">{opt.label}</span>
                          <span className={`block text-[10px] leading-snug ${active ? 'text-white/85' : 'text-[#57534E] dark:text-[#A19E95]'}`}>
                            {opt.desc}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2. Page-Turn Direction (only shown when Pagination is selected) */}
              {resolved.layoutMode === 'paginated' && (
                <div data-testid="popup-page-turn-section">
                  <span className="block text-xs font-medium text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95] mb-1.5">
                    2. Page-Turn Direction
                  </span>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {(
                      [
                        { id: 'ltr', label: 'Left → Right', hint: 'Swipe left for next' },
                        { id: 'rtl', label: 'Right → Left', hint: 'Swipe right for next' },
                        { id: 'bottom-to-top', label: 'Bottom ↑ Top', hint: 'Swipe up for next' },
                      ] as Array<{ id: PageTurnDirection; label: string; hint: string }>
                    ).map((dir) => {
                      const active = resolved.pageTurnDirection === dir.id;
                      return (
                        <button
                          key={dir.id}
                          type="button"
                          aria-pressed={active}
                          data-testid={`popup-page-direction-${dir.id}`}
                          onClick={() => updateDecoupledReader({ pageTurnDirection: dir.id })}
                          className={`flex items-center gap-2.5 rounded-lg border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                            active
                              ? 'border-[#1E3A8A] bg-[#1E3A8A] sepia:border-[#78350F] sepia:bg-[#78350F] dark:border-[#2563EB] dark:bg-[#2563EB] text-white'
                              : 'border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]'
                          }`}
                        >
                          <NavigationDiagram kind={dir.id} active={active} />
                          <span className="min-w-0">
                            <span className="block text-xs font-medium leading-tight">{dir.label}</span>
                            <span className={`block text-[10px] ${active ? 'text-white/85' : 'text-[#57534E] dark:text-[#A19E95]'}`}>
                              {dir.hint}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div
                    data-testid="page-turn-gesture-preview"
                    className="mt-2 flex items-center justify-between gap-3 rounded-lg border border-dashed border-[#D6CEBE] dark:border-[#3A3F4B] bg-[#FAF8F5] dark:bg-[#121316] px-3 py-2 text-[11px] text-[#57534E] dark:text-[#A19E95]"
                  >
                    <span>
                      {resolved.pageTurnDirection === 'rtl'
                        ? 'Center-screen swipe right → Next page · swipe left → Prev page (paragraph order stays logical).'
                        : resolved.pageTurnDirection === 'bottom-to-top'
                          ? 'Center-screen swipe up ↑ Next page · swipe down ↓ Prev page (paragraphs remain top-to-bottom).'
                          : 'Center-screen swipe left ← Next page · swipe right → Prev page.'}
                    </span>
                    <span
                      aria-hidden="true"
                      className={`font-code font-semibold text-[#1E3A8A] dark:text-[#93C5FD] shrink-0 ${
                        resolved.pageTurnDirection === 'rtl'
                          ? 'page-turn-enter-prev'
                          : resolved.pageTurnDirection === 'bottom-to-top'
                            ? 'page-turn-enter-up'
                            : 'page-turn-enter-next'
                      }`}
                    >
                      {resolved.pageTurnDirection === 'rtl'
                        ? '⇄ RTL'
                        : resolved.pageTurnDirection === 'bottom-to-top'
                          ? '⇅ UP'
                          : '⇄ LTR'}
                    </span>
                  </div>

                  {/* Interactive Swipe Gesture Test Pad */}
                  <div
                    data-testid="swipe-gesture-test-pad"
                    onPointerDown={(e) => {
                      if (e.pointerType === 'touch') return;
                      swipeTestOriginRef.current = { x: e.clientX, y: e.clientY };
                    }}
                    onPointerCancel={() => {
                      swipeTestOriginRef.current = null;
                    }}
                    onPointerUp={(e) => {
                      if (e.pointerType === 'touch') return;
                      if (!swipeTestOriginRef.current) return;
                      const start = swipeTestOriginRef.current;
                      swipeTestOriginRef.current = null;
                      const action = resolveSwipePageAction({
                        direction: resolved.pageTurnDirection,
                        deltaX: e.clientX - start.x,
                        deltaY: e.clientY - start.y,
                        thresholdPx: sensitivityThresholds.swipeThresholdPx,
                      });
                      setSwipeTestFeedback(
                        action === 'next-page'
                          ? `Detected Next Page (${resolved.pageTurnDirection})`
                          : action === 'prev-page'
                            ? `Detected Previous Page (${resolved.pageTurnDirection})`
                            : `Swipe further (${sensitivityThresholds.swipeThresholdPx}px threshold) to trigger a page turn.`
                      );
                    }}
                    onTouchStart={(e) => {
                      const t = e.touches[0];
                      if (t) swipeTestOriginRef.current = { x: t.clientX, y: t.clientY };
                    }}
                    onTouchCancel={() => {
                      swipeTestOriginRef.current = null;
                    }}
                    onTouchEnd={(e) => {
                      const t = e.changedTouches[0];
                      if (!t || !swipeTestOriginRef.current) return;
                      const start = swipeTestOriginRef.current;
                      swipeTestOriginRef.current = null;
                      const action = resolveSwipePageAction({
                        direction: resolved.pageTurnDirection,
                        deltaX: t.clientX - start.x,
                        deltaY: t.clientY - start.y,
                        thresholdPx: sensitivityThresholds.swipeThresholdPx,
                      });
                      setSwipeTestFeedback(
                        action === 'next-page'
                          ? `Detected Next Page (${resolved.pageTurnDirection})`
                          : action === 'prev-page'
                            ? `Detected Previous Page (${resolved.pageTurnDirection})`
                            : `Swipe further (${sensitivityThresholds.swipeThresholdPx}px threshold) to trigger a page turn.`
                      );
                    }}
                    style={{ touchAction: 'none' }}
                    className="mt-2 select-none rounded-lg border border-[#D6CEBE] dark:border-[#3A3F4B] bg-[#FFFFFF] dark:bg-[#1A1C20] px-3 py-2.5 text-center text-[11px] font-medium text-[#1C1917] dark:text-[#ECEAE4] cursor-grab active:cursor-grabbing"
                  >
                    {swipeTestFeedback}
                  </div>
                </div>
              )}

              <div>
                <span className="block text-xs font-medium text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95] mb-1.5">
                  Text Reading Direction
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'auto', label: 'Auto' },
                      { id: 'ltr', label: 'Left → Right' },
                      { id: 'rtl', label: 'Right → Left' },
                    ] as Array<{ id: TextDirectionPreference; label: string }>
                  ).map((dirOpt) => (
                    <button
                      key={dirOpt.id}
                      type="button"
                      aria-pressed={resolved.textDirection === dirOpt.id}
                      data-testid={`popup-text-direction-${dirOpt.id}`}
                      onClick={() => void onUpdateSettings({ textDirection: dirOpt.id })}
                      className={`rounded-lg border py-1.5 px-2 text-xs font-medium cursor-pointer ${
                        resolved.textDirection === dirOpt.id
                          ? 'border-[#1E3A8A] bg-[#1E3A8A] sepia:border-[#78350F] sepia:bg-[#78350F] dark:border-[#2563EB] dark:bg-[#2563EB] text-white'
                          : 'border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]'
                      }`}
                    >
                      {dirOpt.label}
                    </button>
                  ))}
                </div>
              </div>

              {onToggleFocusMode && (
                <label className="flex items-center justify-between gap-3 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-3.5 py-2.5 text-xs cursor-pointer">
                  <span>
                    <span className="block font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
                      Focus Mode
                    </span>
                    <span className="block text-[11px] text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                      Hides top navigation bar and chapter metadata while reading long chapters.
                    </span>
                  </span>
                  <input
                    type="checkbox"
                    checked={focusMode}
                    onChange={onToggleFocusMode}
                    data-testid="reader-focus-mode-toggle"
                    className="h-4 w-4 rounded border-[#D6CEBE] text-[#1E3A8A]"
                  />
                </label>
              )}

              {/* Interaction & Gesture Sensitivity */}
              <div className="border-t border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] pt-3 space-y-2.5">
                <span className="block text-xs font-medium text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                  Gesture &amp; Popup Sensitivity
                </span>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  <div>
                    <span className="block text-[11px] text-[#57534E] dark:text-[#A19E95] mb-1">
                      Highlight Hold
                    </span>
                    <div className="flex gap-1 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] p-0.5">
                      {(['quick', 'balanced', 'deliberate'] as HighlightHoldSensitivity[]).map((lvl) => (
                        <button
                          key={lvl}
                          type="button"
                          aria-pressed={accessibilityState.highlightHoldSensitivity === lvl}
                          onClick={() => patchAccessibility({ highlightHoldSensitivity: lvl })}
                          className={`flex-1 rounded py-1 text-[11px] font-medium cursor-pointer ${
                            accessibilityState.highlightHoldSensitivity === lvl
                              ? 'bg-[#1E3A8A] text-white dark:bg-[#2563EB]'
                              : 'text-[#57534E] dark:text-[#A19E95]'
                          }`}
                        >
                          {lvl === 'deliberate' ? 'Firm' : lvl === 'quick' ? 'Quick' : 'Norm'}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <span className="block text-[11px] text-[#57534E] dark:text-[#A19E95] mb-1">
                      Glossary Tap
                    </span>
                    <div className="flex gap-1 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] p-0.5">
                      {(['sensitive', 'balanced', 'deliberate'] as GlossaryTapSensitivity[]).map((lvl) => (
                        <button
                          key={lvl}
                          type="button"
                          aria-pressed={accessibilityState.glossaryTapSensitivity === lvl}
                          onClick={() => patchAccessibility({ glossaryTapSensitivity: lvl })}
                          className={`flex-1 rounded py-1 text-[11px] font-medium capitalize cursor-pointer ${
                            accessibilityState.glossaryTapSensitivity === lvl
                              ? 'bg-[#1E3A8A] text-white dark:bg-[#2563EB]'
                              : 'text-[#57534E] dark:text-[#A19E95]'
                          }`}
                        >
                          {lvl === 'deliberate' ? 'Firm' : lvl === 'sensitive' ? 'Light' : 'Norm'}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <span className="block text-[11px] text-[#57534E] dark:text-[#A19E95] mb-1">
                      Popup &amp; Swipe
                    </span>
                    <div className="flex gap-1 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] p-0.5">
                      {(['sensitive', 'balanced', 'deliberate'] as ReaderPopupSensitivity[]).map((lvl) => (
                        <button
                          key={lvl}
                          type="button"
                          aria-pressed={accessibilityState.readerPopupSensitivity === lvl}
                          onClick={() => patchAccessibility({ readerPopupSensitivity: lvl })}
                          className={`flex-1 rounded py-1 text-[11px] font-medium capitalize cursor-pointer ${
                            accessibilityState.readerPopupSensitivity === lvl
                              ? 'bg-[#1E3A8A] text-white dark:bg-[#2563EB]'
                              : 'text-[#57534E] dark:text-[#A19E95]'
                          }`}
                        >
                          {lvl === 'deliberate' ? 'Firm' : lvl === 'sensitive' ? 'Light' : 'Norm'}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </section>
            );
          })()}

          {/* TAB 3: AUTO-SCROLL & AI VOICE */}
          {activeTab === 'playback' && (
            <section
              id="reader-tabpanel-playback"
              role="tabpanel"
              aria-labelledby="reader-tab-playback"
              className="space-y-4"
            >
              {/* Auto-Scroll Controls */}
              <div className="space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
                  <MoveVertical className="h-3.5 w-3.5 text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD]" aria-hidden="true" />
                  <span>Auto-Scroll &amp; Resume</span>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <span className="block text-xs text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                      Auto-Scroll Speed
                    </span>
                    <div className="mt-1.5 flex gap-1 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] p-0.5">
                      {(['off', 'slow', 'medium', 'fast'] as AutoScrollSpeed[]).map((speed) => (
                        <button
                          key={speed}
                          type="button"
                          aria-pressed={settings.autoScrollSpeed === speed}
                          data-testid={`popup-autoscroll-${speed}`}
                          onClick={() => void onUpdateSettings({ autoScrollSpeed: speed })}
                          className={`flex-1 rounded py-1 text-xs font-medium capitalize cursor-pointer ${
                            settings.autoScrollSpeed === speed
                              ? 'bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#2563EB] text-white'
                              : 'text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]'
                          }`}
                        >
                          {speed}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <span className="block text-xs text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                      Scroll Transition
                    </span>
                    <div className="mt-1.5 flex gap-1 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] p-0.5">
                      {(['smooth', 'instant'] as ScrollBehaviorPreference[]).map((beh) => (
                        <button
                          key={beh}
                          type="button"
                          aria-pressed={settings.scrollBehavior === beh}
                          onClick={() => void onUpdateSettings({ scrollBehavior: beh })}
                          className={`flex-1 rounded py-1 text-xs font-medium capitalize cursor-pointer ${
                            settings.scrollBehavior === beh
                              ? 'bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#2563EB] text-white'
                              : 'text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]'
                          }`}
                        >
                          {beh}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <label className="flex items-center justify-between gap-3 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-3.5 py-2.5 text-xs cursor-pointer">
                  <span className="font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
                    Auto-resume scroll position when reopening a book
                  </span>
                  <input
                    type="checkbox"
                    checked={settings.autoResumeScroll}
                    onChange={(e) => void onUpdateSettings({ autoResumeScroll: e.target.checked })}
                    className="h-4 w-4 rounded border-[#D6CEBE] text-[#1E3A8A]"
                  />
                </label>
              </div>

              {/* AI Read-Aloud & Voice-to-Text Controls */}
              <div className="border-t border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] pt-4 space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
                  <Volume2 className="h-3.5 w-3.5 text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD]" aria-hidden="true" />
                  <span>AI Narration &amp; Voice-to-Text</span>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <label className="flex items-center justify-between gap-2 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-3 py-2 text-xs cursor-pointer">
                    <span className="font-medium">Show TTS Audio Bar</span>
                    <input
                      type="checkbox"
                      data-testid="popup-tts-toggle"
                      checked={accessibilityState.ttsEnabled}
                      onChange={(e) => patchAccessibility({ ttsEnabled: e.target.checked })}
                      className="h-4 w-4 rounded border-[#D6CEBE] text-[#1E3A8A]"
                    />
                  </label>

                  <label className="flex items-center justify-between gap-2 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-3 py-2 text-xs cursor-pointer">
                    <span className="font-medium">Live Narration Captions</span>
                    <input
                      type="checkbox"
                      data-testid="popup-tts-captions-toggle"
                      checked={accessibilityState.ttsCaptionsEnabled}
                      onChange={(e) => patchAccessibility({ ttsCaptionsEnabled: e.target.checked })}
                      className="h-4 w-4 rounded border-[#D6CEBE] text-[#1E3A8A]"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <div className="flex items-center justify-between text-xs text-[#57534E] dark:text-[#A19E95]">
                      <label htmlFor="popup-tts-rate">Speech Rate</label>
                      <span className="font-code tabular-nums">{accessibilityState.ttsRate.toFixed(1)}×</span>
                    </div>
                    <input
                      id="popup-tts-rate"
                      type="range"
                      min={0.6}
                      max={1.8}
                      step={0.1}
                      value={accessibilityState.ttsRate}
                      onChange={(e) => patchAccessibility({ ttsRate: Number(e.target.value) })}
                      className="mt-2 w-full accent-[#1E3A8A]"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs text-[#57534E] dark:text-[#A19E95]">
                      <label htmlFor="popup-tts-pitch">Voice Pitch</label>
                      <span className="font-code tabular-nums">{accessibilityState.ttsPitch.toFixed(1)}</span>
                    </div>
                    <input
                      id="popup-tts-pitch"
                      type="range"
                      min={0.8}
                      max={1.3}
                      step={0.1}
                      value={accessibilityState.ttsPitch}
                      onChange={(e) => patchAccessibility({ ttsPitch: Number(e.target.value) })}
                      className="mt-2 w-full accent-[#1E3A8A]"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs text-[#57534E] dark:text-[#A19E95]">
                      <label htmlFor="popup-tts-volume">Narration Volume</label>
                      <span className="font-code tabular-nums">{Math.round((accessibilityState.ttsVolume ?? 1) * 100)}%</span>
                    </div>
                    <input
                      id="popup-tts-volume"
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={accessibilityState.ttsVolume ?? 1}
                      onChange={(e) => patchAccessibility({ ttsVolume: Number(e.target.value) })}
                      className="mt-2 w-full accent-[#1E3A8A]"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="popup-tts-voice" className="block text-[11px] text-[#57534E] dark:text-[#A19E95] mb-1">
                    AI / System Voice
                  </label>
                  <select
                    id="popup-tts-voice"
                    value={accessibilityState.ttsVoiceName}
                    onChange={(e) => patchAccessibility({ ttsVoiceName: e.target.value })}
                    className="w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2.5 py-1.5 text-xs text-[#1C1917] dark:text-[#ECEAE4]"
                  >
                    <option value="">System Default Voice</option>
                    {availableVoices.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] p-3 space-y-1.5">
                  <label className="flex items-center justify-between gap-2 text-xs cursor-pointer">
                    <span className="inline-flex items-center gap-1.5 font-medium text-[#1C1917] dark:text-[#ECEAE4]">
                      <Mic className="h-3.5 w-3.5 text-[#1E3A8A] dark:text-[#93C5FD]" aria-hidden="true" />
                      <span>AI Voice-to-Text Commands (Push-to-Talk)</span>
                    </span>
                    <input
                      type="checkbox"
                      data-testid="popup-voice-commands-toggle"
                      checked={accessibilityState.voiceCommandsEnabled}
                      onChange={(e) => patchAccessibility({ voiceCommandsEnabled: e.target.checked })}
                      className="h-4 w-4 rounded border-[#D6CEBE] text-[#1E3A8A]"
                    />
                  </label>
                  <p className="text-[11px] text-[#57534E] dark:text-[#A19E95]">
                    Uses browser SpeechRecognition (only while pressing Push-to-Talk) plus a typed command bar for &ldquo;next page&rdquo;, &ldquo;read aloud&rdquo;, &ldquo;pause&rdquo;, &ldquo;bookmark&rdquo;, or &ldquo;open community&rdquo;.
                  </p>
                </div>

                {/* iPhone / PC Camera Eye-Tracker Auto-Scroll Controls */}
                <div className="rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] p-3 space-y-3">
                  <label className="flex items-center justify-between gap-2 text-xs cursor-pointer">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[#1C1917] dark:text-[#ECEAE4]">
                      <Eye className="h-3.5 w-3.5 text-[#1E3A8A] dark:text-[#93C5FD]" aria-hidden="true" />
                      <span>Eye-Tracked Auto-Scroll (iPhone / PC Camera)</span>
                    </span>
                    <input
                      type="checkbox"
                      data-testid="popup-eye-scroll-toggle"
                      checked={accessibilityState.eyeTrackingScroll.enabled}
                      onChange={(e) =>
                        patchAccessibility({
                          eyeTrackingScroll: {
                            ...accessibilityState.eyeTrackingScroll,
                            enabled: e.target.checked,
                            inputMode:
                              e.target.checked &&
                              eyePlatform.platform === 'android' &&
                              accessibilityState.eyeTrackingScroll.inputMode === 'pointer-dwell'
                                ? 'camera-gaze'
                                : accessibilityState.eyeTrackingScroll.inputMode,
                          },
                        })
                      }
                      className="h-4 w-4 rounded border-[#D6CEBE] text-[#1E3A8A]"
                    />
                  </label>

                  <p
                    data-testid="popup-eye-platform-notice"
                    className={`rounded-md border px-2.5 py-1.5 text-[11px] leading-snug ${
                      eyePlatform.platform === 'android'
                        ? 'border-amber-300 bg-amber-50/70 text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200'
                        : 'border-[#E5DFD3] bg-[#FFFFFF] text-[#57534E] dark:border-[#2D3139] dark:bg-[#1A1C20] dark:text-[#A19E95]'
                    }`}
                  >
                    <strong className="font-semibold">{eyePlatform.label}:</strong>{' '}
                    {eyePlatform.guidance}
                  </p>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div>
                      <span className="block text-[11px] text-[#57534E] dark:text-[#A19E95] mb-1">
                        Tracking Input
                      </span>
                      <div className="flex gap-1 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FFFFFF] dark:bg-[#1A1C20] p-0.5">
                        {(
                          [
                            {
                              id: 'pointer-dwell',
                              label: eyePlatform.platform === 'desktop' ? 'Pointer Dwell' : 'iOS Eye Cursor',
                            },
                            {
                              id: 'camera-gaze',
                              label: eyePlatform.platform === 'desktop' ? 'PC Camera' : 'Front Camera',
                            },
                          ] as Array<{ id: EyeTrackingInputMode; label: string }>
                        ).map((mode) => (
                          <button
                            key={mode.id}
                            type="button"
                            data-testid={`popup-eye-input-${mode.id}`}
                            aria-pressed={accessibilityState.eyeTrackingScroll.inputMode === mode.id}
                            onClick={() =>
                              patchAccessibility({
                                eyeTrackingScroll: {
                                  ...accessibilityState.eyeTrackingScroll,
                                  inputMode: mode.id,
                                },
                              })
                            }
                            className={`flex-1 rounded py-1 text-[11px] font-medium cursor-pointer ${
                              accessibilityState.eyeTrackingScroll.inputMode === mode.id
                                ? 'bg-[#1E3A8A] text-white dark:bg-[#2563EB]'
                                : 'text-[#57534E] dark:text-[#A19E95]'
                            }`}
                          >
                            {mode.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <span className="block text-[11px] text-[#57534E] dark:text-[#A19E95] mb-1">
                        Reading Direction
                      </span>
                      <div className="flex gap-1 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FFFFFF] dark:bg-[#1A1C20] p-0.5">
                        {(
                          [
                            { id: 'bidirectional', label: 'Up & Down' },
                            { id: 'down-only', label: 'Down Only' },
                          ] as Array<{ id: EyeTrackingDirectionMode; label: string }>
                        ).map((dir) => (
                          <button
                            key={dir.id}
                            type="button"
                            aria-pressed={accessibilityState.eyeTrackingScroll.directionMode === dir.id}
                            onClick={() =>
                              patchAccessibility({
                                eyeTrackingScroll: {
                                  ...accessibilityState.eyeTrackingScroll,
                                  directionMode: dir.id,
                                },
                              })
                            }
                            className={`flex-1 rounded py-1 text-[11px] font-medium cursor-pointer ${
                              accessibilityState.eyeTrackingScroll.directionMode === dir.id
                                ? 'bg-[#1E3A8A] text-white dark:bg-[#2563EB]'
                                : 'text-[#57534E] dark:text-[#A19E95]'
                            }`}
                          >
                            {dir.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div>
                      <span className="block text-[11px] text-[#57534E] dark:text-[#A19E95] mb-1">
                        Gaze Sensitivity
                      </span>
                      <div className="flex gap-1 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FFFFFF] dark:bg-[#1A1C20] p-0.5">
                        {(['gentle', 'balanced', 'responsive'] as EyeTrackingSensitivity[]).map((sens) => (
                          <button
                            key={sens}
                            type="button"
                            aria-pressed={accessibilityState.eyeTrackingScroll.sensitivity === sens}
                            onClick={() =>
                              patchAccessibility({
                                eyeTrackingScroll: {
                                  ...accessibilityState.eyeTrackingScroll,
                                  sensitivity: sens,
                                },
                              })
                            }
                            className={`flex-1 rounded py-1 text-[11px] font-medium capitalize cursor-pointer ${
                              accessibilityState.eyeTrackingScroll.sensitivity === sens
                                ? 'bg-[#1E3A8A] text-white dark:bg-[#2563EB]'
                                : 'text-[#57534E] dark:text-[#A19E95]'
                            }`}
                          >
                            {sens === 'responsive' ? 'High' : sens === 'balanced' ? 'Norm' : 'Gentle'}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between text-[11px] text-[#57534E] dark:text-[#A19E95]">
                        <label htmlFor="popup-eye-dwell">Dwell Delay</label>
                        <span className="font-code tabular-nums">
                          {accessibilityState.eyeTrackingScroll.dwellMs}ms
                        </span>
                      </div>
                      <input
                        id="popup-eye-dwell"
                        type="range"
                        min={180}
                        max={800}
                        step={20}
                        value={accessibilityState.eyeTrackingScroll.dwellMs}
                        onChange={(e) =>
                          patchAccessibility({
                            eyeTrackingScroll: {
                              ...accessibilityState.eyeTrackingScroll,
                              dwellMs: Number(e.target.value),
                            },
                          })
                        }
                        className="mt-2 w-full accent-[#1E3A8A]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 text-[11px]">
                    <label className="flex items-center justify-between gap-2 rounded border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FFFFFF] dark:bg-[#1A1C20] px-2.5 py-1.5 cursor-pointer">
                      <span>Tap Screen to Pause</span>
                      <input
                        type="checkbox"
                        checked={accessibilityState.eyeTrackingScroll.pauseOnTap}
                        onChange={(e) =>
                          patchAccessibility({
                            eyeTrackingScroll: {
                              ...accessibilityState.eyeTrackingScroll,
                              pauseOnTap: e.target.checked,
                            },
                          })
                        }
                        className="h-3.5 w-3.5 rounded border-[#D6CEBE] text-[#1E3A8A]"
                      />
                    </label>

                    <label className="flex items-center justify-between gap-2 rounded border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FFFFFF] dark:bg-[#1A1C20] px-2.5 py-1.5 cursor-pointer">
                      <span>Show Gaze Edge Guides</span>
                      <input
                        type="checkbox"
                        checked={accessibilityState.eyeTrackingScroll.showEdgeZonesGuide}
                        onChange={(e) =>
                          patchAccessibility({
                            eyeTrackingScroll: {
                              ...accessibilityState.eyeTrackingScroll,
                              showEdgeZonesGuide: e.target.checked,
                            },
                          })
                        }
                        className="h-3.5 w-3.5 rounded border-[#D6CEBE] text-[#1E3A8A]"
                      />
                    </label>
                  </div>

                  <p className="text-[10px] leading-snug text-[#57534E] dark:text-[#A19E95]">
                    Supports PC Camera (local browser webcam gaze tracking), iOS 18+ Eye Tracking Cursor, or Pointer Dwell. Looking or dwelling in the lower or upper reading bands smoothly scrolls down or up, with a Play/Pause &amp; Calibrate button at the bottom-left.
                  </p>
                </div>
              </div>
            </section>
          )}

          {/* TAB 3: TRANSLATION */}
          {activeTab === 'translation' && (
            <section
              id="reader-tabpanel-translation"
              role="tabpanel"
              aria-labelledby="reader-tab-translation"
              className="space-y-4"
            >
              <div>
                <span className="block text-xs font-medium text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95] mb-1.5">
                  Translation Layout
                </span>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                  {(
                    [
                      { id: 'translated', label: 'Translated Only' },
                      { id: 'original-above', label: 'Small Original ↑' },
                      { id: 'translation-above', label: 'Small Translation ↑' },
                      { id: 'side-by-side', label: 'Side-by-Side' },
                      { id: 'original', label: 'Original Only' },
                    ] as Array<{ id: TranslationDisplayMode; label: string }>
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      aria-pressed={displayMode === m.id}
                      onClick={() => onChangeDisplayMode(m.id)}
                      className={`rounded-lg border py-1.5 px-1.5 sm:px-2 text-[11px] sm:text-xs font-medium leading-tight cursor-pointer ${
                        displayMode === m.id
                          ? 'border-[#1E3A8A] bg-[#1E3A8A] sepia:border-[#78350F] sepia:bg-[#78350F] dark:border-[#2563EB] dark:bg-[#2563EB] text-white'
                          : 'border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="popup-target-lang"
                    className="block text-[11px] text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95] mb-1"
                  >
                    Target Language
                  </label>
                  <select
                    id="popup-target-lang"
                    value={targetLanguage}
                    onChange={(e) => onChangeTargetLanguage(e.target.value as LanguageCode)}
                    className="w-full rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-3 py-2 text-xs text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] focus:border-[#1E3A8A] focus:outline-none"
                  >
                    {Object.entries(LANGUAGE_LABELS).map(([code, label]) => (
                      <option key={code} value={code}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="popup-style-select"
                    className="block text-[11px] text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95] mb-1"
                  >
                    Translation Style
                  </label>
                  <select
                    id="popup-style-select"
                    value={style}
                    onChange={(e) => onChangeStyle(e.target.value as TranslationStyle)}
                    className="w-full rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-3 py-2 text-xs text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] focus:border-[#1E3A8A] focus:outline-none"
                  >
                    {Object.entries(TRANSLATION_STYLE_LABELS).map(([code, label]) => (
                      <option key={code} value={code}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <label className="flex items-center justify-between gap-3 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-3.5 py-2.5 text-xs cursor-pointer">
                <span className="font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
                  Underline glossary terms while reading
                </span>
                <input
                  type="checkbox"
                  checked={settings.showGlossaryHints}
                  onChange={(e) => void onUpdateSettings({ showGlossaryHints: e.target.checked })}
                  className="h-4 w-4 rounded border-[#D6CEBE] text-[#1E3A8A]"
                />
              </label>

              {/* Preferred Translation Engine & Routing Selector */}
              <div
                data-testid="popup-translation-engine-section"
                className="border-t border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] pt-4 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
                    <Cpu className="h-3.5 w-3.5 text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD]" aria-hidden="true" />
                    <span>Preferred Translation Engine</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onNavigate('settings');
                    }}
                    className="text-[11px] font-medium text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD] hover:underline cursor-pointer"
                  >
                    AI Provider Settings →
                  </button>
                </div>

                <div>
                  <label
                    htmlFor="popup-translation-engine"
                    className="block text-[11px] text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95] mb-1"
                  >
                    AI Translation Model / Engine
                  </label>
                  {providersLoading ? (
                    <div className="h-9 animate-pulse rounded-lg bg-[#E5DFD3]/50 dark:bg-[#22252B]" />
                  ) : (
                    <select
                      id="popup-translation-engine"
                      data-testid="popup-translation-engine-select"
                      value={settings.activeProviderId}
                      onChange={(e) => {
                        const nextId = e.target.value;
                        const chosen = providers.find((p) => p.id === nextId);
                        if (chosen && !chosen.available) return;
                        const nextMode: ApiConnectionMode =
                          nextId === 'mock-translator'
                            ? 'mock'
                            : nextId === 'custom-endpoint'
                              ? 'custom-endpoint'
                              : 'server-env';
                        setConnResult(null);
                        void onUpdateSettings({
                          activeProviderId: nextId,
                          apiConnectionMode: nextMode,
                        });
                      }}
                      className="w-full rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-3 py-2 text-xs text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] focus:border-[#1E3A8A] focus:outline-none"
                    >
                      {providers.length === 0 ? (
                        <option value={settings.activeProviderId}>
                          {settings.activeProviderId === 'mock-translator'
                            ? 'Built-in Mock Translation Service'
                            : settings.activeProviderId}
                        </option>
                      ) : (
                        providers.map((p) => (
                          <option key={p.id} value={p.id} disabled={!p.available}>
                            {p.name} — {p.vendor}{' '}
                            {!p.available
                              ? p.status === 'adapter-not-implemented'
                                ? '(Adapter Not Implemented)'
                                : `(Unavailable — Missing ${p.serverEnvVar || 'Key'})`
                              : p.isMock
                                ? '(Available)'
                                : p.status === 'connection-verified' || p.status === 'live-active'
                                  ? '(Verified)'
                                  : p.status === 'secret-unverified'
                                    ? '(Key Configured — Untested)'
                                    : '(Custom Proxy)'}
                          </option>
                        ))
                      )}
                    </select>
                  )}
                  {selectedProvider && (
                    <p className="mt-1 text-[11px] leading-snug text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                      {selectedProvider.requiresVerificationNote}
                    </p>
                  )}
                  {selectedProvider && !selectedProvider.available && (
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#D6CEBE] dark:border-[#3A3F4B] bg-[#FAF8F5] dark:bg-[#121316] px-2.5 py-2 text-[11px] text-[#57534E] dark:text-[#C7C4BA]">
                      <span>Selected engine is unavailable; switch to an available engine or Local Mock.</span>
                      <button
                        type="button"
                        onClick={() =>
                          void onUpdateSettings({
                            activeProviderId: 'mock-translator',
                            apiConnectionMode: 'mock',
                          })
                        }
                        className="rounded bg-[#1E3A8A] dark:bg-[#2563EB] px-2 py-1 text-[11px] font-medium text-white cursor-pointer"
                      >
                        Use Mock Service
                      </button>
                    </div>
                  )}
                </div>

                {settings.apiConnectionMode === 'custom-endpoint' && (
                  <div className="space-y-2 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] p-3">
                    <div>
                      <label
                        htmlFor="popup-custom-url"
                        className="block text-[11px] font-medium text-[#57534E] dark:text-[#A19E95]"
                      >
                        OpenAI-Compatible Endpoint URL
                      </label>
                      <input
                        id="popup-custom-url"
                        type="url"
                        value={settings.customApiEndpoint}
                        onChange={(e) => void onUpdateSettings({ customApiEndpoint: e.target.value })}
                        placeholder="http://localhost:11434/v1/chat/completions"
                        className="mt-1 w-full rounded-md border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FFFFFF] dark:bg-[#1A1C20] px-2.5 py-1.5 text-xs text-[#1C1917] dark:text-[#ECEAE4]"
                      />
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="popup-custom-model"
                          className="block text-[11px] font-medium text-[#57534E] dark:text-[#A19E95]"
                        >
                          Custom Model Name
                        </label>
                        <input
                          id="popup-custom-model"
                          type="text"
                          value={settings.customModelName}
                          onChange={(e) => void onUpdateSettings({ customModelName: e.target.value })}
                          placeholder="e.g. qwen2.5:14b"
                          className="mt-1 w-full rounded-md border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FFFFFF] dark:bg-[#1A1C20] px-2.5 py-1.5 text-xs text-[#1C1917] dark:text-[#ECEAE4]"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="popup-custom-env"
                          className="block text-[11px] font-medium text-[#57534E] dark:text-[#A19E95]"
                        >
                          Server Env Secret Name
                        </label>
                        <input
                          id="popup-custom-env"
                          type="text"
                          value={settings.customEnvVarName}
                          onChange={(e) => void onUpdateSettings({ customEnvVarName: e.target.value })}
                          placeholder="CUSTOM_TRANSLATION_API_KEY"
                          className="mt-1 w-full rounded-md border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FFFFFF] dark:bg-[#1A1C20] px-2.5 py-1.5 font-code text-xs text-[#1C1917] dark:text-[#ECEAE4]"
                        />
                      </div>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-2 text-[11px] text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.fallbackToMockWhenUnconfigured}
                      onChange={(e) =>
                        void onUpdateSettings({ fallbackToMockWhenUnconfigured: e.target.checked })
                      }
                      className="h-3.5 w-3.5 rounded border-[#D6CEBE] text-[#1E3A8A]"
                    />
                    <span>Fallback to Local Mock if key is unset</span>
                  </label>

                  <button
                    type="button"
                    disabled={testingConn}
                    onClick={() => void handleTestEngineConnection()}
                    data-testid="popup-test-engine-btn"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-2.5 py-1 text-[11px] font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] hover:border-[#1E3A8A] disabled:opacity-50 cursor-pointer"
                  >
                    {testingConn ? 'Testing...' : 'Test Engine'}
                  </button>
                </div>

                {connResult && (
                  <p
                    role="status"
                    data-testid="popup-engine-test-result"
                    className={`rounded-md border px-2.5 py-1.5 text-[11px] ${
                      connResult.ok
                        ? 'border-emerald-300 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
                        : 'border-red-300 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-red-800 dark:text-red-300'
                    }`}
                  >
                    {connResult.message}{' '}
                    {connResult.latencyMs > 0 && (
                      <span className="font-code tabular-nums">({connResult.latencyMs}ms)</span>
                    )}
                  </p>
                )}
              </div>

              {/* Recrawl Current Page (3 attempts / 6h) */}
              <div className="border-t border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] pt-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
                    <Globe className="h-3.5 w-3.5 text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD]" aria-hidden="true" />
                    <span>Recrawl Source Page</span>
                  </div>
                  <span
                    data-testid="recrawl-quota-text"
                    className="font-code text-[11px] text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95] tabular-nums"
                  >
                    {isUnlimitedStaff ? (
                      'Unlimited (Owner / Admin)'
                    ) : (
                      <>
                        {recrawlRemaining} / {recrawlLimit} left per {recrawlWindowHours}h
                        {recrawlExhausted && recrawlQuota?.resetAt
                          ? ` · resets in ${formatRecrawlResetCountdown(recrawlQuota.resetAt)}`
                          : ''}
                      </>
                    )}
                  </span>
                </div>

                <div className="flex flex-col gap-2 sm:flex-row">
                  <label htmlFor="recrawl-source-url" className="sr-only">
                    Source webpage URL for recrawl
                  </label>
                  <input
                    id="recrawl-source-url"
                    type="url"
                    value={recrawlUrlInput}
                    onChange={(e) => setRecrawlUrlInput(e.target.value)}
                    data-testid="recrawl-url-input"
                    placeholder="https://example.org/story/chapter-1"
                    className="min-w-0 flex-1 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-3 py-1.5 text-xs text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] focus:border-[#1E3A8A] focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={recrawling || !onRecrawlPage}
                    onClick={() => void handleRecrawlSubmit()}
                    data-testid="recrawl-page-btn"
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-3.5 py-1.5 text-xs font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] hover:border-[#1E3A8A] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {recrawling ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        <span>Recrawling...</span>
                      </>
                    ) : (
                      <>
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Recrawl Page</span>
                      </>
                    )}
                  </button>
                </div>

                {recrawlFeedback && (
                  <p
                    role="status"
                    data-testid="recrawl-feedback"
                    className={`text-xs ${
                      recrawlFeedback.tone === 'ok'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-red-700 dark:text-red-300'
                    }`}
                  >
                    {recrawlFeedback.message}
                  </p>
                )}
              </div>

              {/* Retranslate Page or Entire Book (Paid Tier) */}
              <div className="border-t border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] pt-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
                    {hasPaidTier ? (
                      <RotateCw
                        className="h-3.5 w-3.5 text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD]"
                        aria-hidden="true"
                      />
                    ) : (
                      <Lock
                        className="h-3.5 w-3.5 text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]"
                        aria-hidden="true"
                      />
                    )}
                    <span>Retranslate Page or Book</span>
                  </div>
                  <span
                    data-testid="retranslate-tier-status"
                    className="text-[11px] font-medium text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]"
                  >
                    {tierLabel} · {hasPaidTier ? 'Unlocked' : 'Paid Tier Required'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={retranslatingScope !== null || !onRetranslate}
                    onClick={() => void handleRetranslateAction('chapter')}
                    data-testid="retranslate-page-btn"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-3 py-1.5 text-xs font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] hover:border-[#1E3A8A] disabled:opacity-50 whitespace-nowrap cursor-pointer"
                  >
                    {retranslatingScope === 'chapter' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>Retranslate Page</span>
                  </button>

                  <button
                    type="button"
                    disabled={retranslatingScope !== null || !onRetranslate}
                    onClick={() => void handleRetranslateAction('book')}
                    data-testid="retranslate-book-btn"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-3 py-1.5 text-xs font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] hover:border-[#1E3A8A] disabled:opacity-50 whitespace-nowrap cursor-pointer"
                  >
                    {retranslatingScope === 'book' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>Retranslate Book</span>
                  </button>

                  {!hasPaidTier && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onNavigate('requests');
                      }}
                      data-testid="retranslate-upgrade-btn"
                      className="inline-flex items-center gap-1 rounded-lg bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#2563EB] px-3 py-1.5 text-xs font-medium text-white hover:opacity-90 whitespace-nowrap cursor-pointer"
                    >
                      <span>View Paid Tiers</span>
                    </button>
                  )}
                </div>

                {retranslateFeedback && (
                  <p
                    role="status"
                    data-testid="retranslate-feedback"
                    className={`text-xs ${
                      retranslateFeedback.tone === 'ok'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-red-700 dark:text-red-300'
                    }`}
                  >
                    {retranslateFeedback.message}
                  </p>
                )}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
