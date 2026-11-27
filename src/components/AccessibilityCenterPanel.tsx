import { useEffect, useMemo, useState } from 'react';
import {
  Accessibility,
  AlignLeft,
  BookOpen,
  Ear,
  Eye,
  Hand,
  Mic,
  RotateCcw,
  Sparkles,
  Vibrate,
  Volume2,
} from 'lucide-react';
import {
  ACCESSIBILITY_PRESETS,
  applyAccessibilityPreset,
  buildHapticPulsePattern,
  clampMagnifierScale,
  DEFAULT_ACCESSIBILITY_SETTINGS,
  detectEyeTrackingPlatform,
  mergeAccessibilitySettings,
  resolveReadingFontClass,
} from '../../shared/accessibility';
import type {
  AccessibilityContrastMode,
  AccessibilityPresetId,
  AccessibilitySettings,
  ColorVisionMode,
  DyslexiaFontChoice,
  EyeTrackingDirectionMode,
  EyeTrackingInputMode,
  EyeTrackingSensitivity,
  HapticSpeed,
  HapticTriggersConfig,
  NarrationTouchZoneAction,
  PageTintOption,
  UserSettings,
} from '../../shared/types';

interface AccessibilityCenterPanelProps {
  accessibility: AccessibilitySettings | undefined;
  readerSettings?: Pick<UserSettings, 'fontSize' | 'lineHeight' | 'paragraphSpacing' | 'fontFamily'>;
  onUpdateAccessibility: (next: AccessibilitySettings) => Promise<void> | void;
}

const CONTRAST_OPTIONS: Array<{ id: AccessibilityContrastMode; label: string; note: string }> = [
  { id: 'standard', label: 'Standard Theme', note: 'Follows Light / Sepia / Dark selection' },
  { id: 'high-contrast-light', label: 'High-Contrast Light', note: 'Pure white paper, black ink & crisp borders' },
  { id: 'high-contrast-dark', label: 'High-Contrast Dark', note: 'Pure black surface, white ink & silver/white focus rings' },
];

const CVD_OPTIONS: Array<{ id: ColorVisionMode; label: string; note: string }> = [
  { id: 'none', label: 'Default Palette', note: 'Standard Blue / Red semantic tokens' },
  { id: 'protanopia', label: 'Protanopia Safe', note: 'Okabe-Ito Blue / Orange distinction + text icons' },
  { id: 'deuteranopia', label: 'Deuteranopia Safe', note: 'High-separation Blue / Amber contrast + labels' },
  { id: 'tritanopia', label: 'Tritanopia Safe', note: 'Cyan-Teal / Crimson-Orange distinction + icons' },
];

const FONT_OPTIONS: Array<{ id: DyslexiaFontChoice; label: string }> = [
  { id: 'default', label: 'Reader Default' },
  { id: 'lexend', label: 'Lexend (Focus & Fluency)' },
  { id: 'atkinson', label: 'Atkinson Hyperlegible' },
  { id: 'opendyslexic-fallback', label: 'OpenDyslexic (Dyslexia-Friendly)' },
  { id: 'clean-sans', label: 'Clean UI Sans' },
  { id: 'classic-serif', label: 'Classic Book Serif' },
];

const TINT_OPTIONS: Array<{ id: PageTintOption; label: string; swatchClass: string }> = [
  { id: 'default', label: 'Default Paper', swatchClass: 'bg-[#FAF8F5] dark:bg-[#121316]' },
  { id: 'cream', label: 'Soft Cream', swatchClass: 'bg-[#FDF6E3] dark:bg-[#231F18]' },
  { id: 'soft-blue', label: 'Calm Blue', swatchClass: 'bg-[#EEF5FB] dark:bg-[#141D29]' },
  { id: 'mint', label: 'Mint Relief', swatchClass: 'bg-[#EDF7F1] dark:bg-[#13221A]' },
  { id: 'warm-peach', label: 'Warm Peach', swatchClass: 'bg-[#FDF0E6] dark:bg-[#261B15]' },
];

const TOUCH_ZONE_ACTIONS: Array<{ id: NarrationTouchZoneAction; label: string }> = [
  { id: 'rewind', label: 'Rewind Paragraph' },
  { id: 'pause-resume', label: 'Pause / Resume' },
  { id: 'fast-forward', label: 'Next Paragraph' },
  { id: 'stop', label: 'Stop Narration' },
  { id: 'none', label: 'Disabled' },
];

export function AccessibilityCenterPanel({
  accessibility,
  readerSettings,
  onUpdateAccessibility,
}: AccessibilityCenterPanelProps) {
  const current = useMemo(() => mergeAccessibilitySettings(accessibility), [accessibility]);
  const [previewFocusedParaIdx, setPreviewFocusedParaIdx] = useState(1);
  const eyePlatform = useMemo(
    () =>
      detectEyeTrackingPlatform(
        typeof navigator !== 'undefined' ? navigator.userAgent : '',
        typeof navigator !== 'undefined' ? navigator.maxTouchPoints ?? 0 : 0
      ),
    []
  );

  const vibrateSupported =
    typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
  const speechSynthSupported =
    typeof window !== 'undefined' && 'speechSynthesis' in window;
  const speechRecSupported =
    typeof window !== 'undefined' &&
    Boolean(
      (window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown })
        .SpeechRecognition ||
        (window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown })
          .webkitSpeechRecognition
    );

  const [availableVoices, setAvailableVoices] = useState<string[]>([]);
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

  const patchA11y = (patch: Partial<AccessibilitySettings>) => {
    const merged = mergeAccessibilitySettings({
      ...current,
      ...patch,
      preset: patch.preset ?? 'none',
    });
    void onUpdateAccessibility(merged);
  };

  const toggleHapticTrigger = (key: keyof HapticTriggersConfig, enabled: boolean) => {
    patchA11y({
      hapticsEnabled: enabled ? true : current.hapticsEnabled,
      hapticTriggers: {
        ...current.hapticTriggers,
        [key]: enabled,
      },
    });
  };

  const applyPreset = (presetId: AccessibilityPresetId) => {
    const next = applyAccessibilityPreset(current, presetId);
    void onUpdateAccessibility(next);
  };

  const handleTestHaptic = (event: 'page-turn' | 'scroll-step' | 'highlight' = 'page-turn') => {
    if (!vibrateSupported) return;
    navigator.vibrate(buildHapticPulsePattern(current.hapticPatternMode, event, current.hapticSpeed));
  };

  const previewFontClass = resolveReadingFontClass({
    fontFamily: readerSettings?.fontFamily,
    dyslexiaFont: current.dyslexiaFont,
  });

  const previewTintClass =
    current.contrastMode === 'high-contrast-dark'
      ? 'bg-black text-white border-white/60'
      : current.contrastMode === 'high-contrast-light'
        ? 'bg-white text-black border-black/50'
        : current.pageTint === 'cream'
          ? 'a11y-tint-cream text-[#1C1917] dark:text-[#ECEAE4] border-[#DFD2B7] dark:border-[#3A3428]'
          : current.pageTint === 'soft-blue'
            ? 'a11y-tint-soft-blue text-[#1C1917] dark:text-[#ECEAE4] border-[#C7DDF0] dark:border-[#243447]'
            : current.pageTint === 'mint'
              ? 'a11y-tint-mint text-[#1C1917] dark:text-[#ECEAE4] border-[#C6E6D4] dark:border-[#233D2E]'
              : current.pageTint === 'warm-peach'
                ? 'a11y-tint-warm-peach text-[#1C1917] dark:text-[#ECEAE4] border-[#ECCDBE] dark:border-[#422E24]'
                : 'bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] border-[#E5DFD3] dark:border-[#2D3139]';

  const previewFontSizePx = readerSettings?.fontSize ?? 18;
  const previewLineHeight = readerSettings?.lineHeight ?? 1.7;

  return (
    <section
      id="settings-accessibility"
      data-testid="accessibility-center-panel"
      className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-5 space-y-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD]">
            <Accessibility className="h-4 w-4" aria-hidden="true" />
            <span>Accessibility Center</span>
          </div>
          <h2 className="mt-1 font-reading text-xl font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
            App-Wide Visual, Dyslexia, Audio &amp; Tactile Controls
          </h2>
          <p className="mt-1 text-xs text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
            Applies immediately across Home, Reader, Bookmarks, Settings, Community, and dialogs.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void onUpdateAccessibility(mergeAccessibilitySettings(DEFAULT_ACCESSIBILITY_SETTINGS))}
          data-testid="a11y-reset-btn"
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] px-3 py-1.5 text-xs font-medium text-[#1C1917] dark:text-[#ECEAE4] hover:border-[#1E3A8A] cursor-pointer"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Reset Defaults</span>
        </button>
      </div>

      {/* 1. One-Click Presets */}
      <div className="space-y-2.5">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1C1917] dark:text-[#ECEAE4]">
          <Sparkles className="h-3.5 w-3.5 text-[#1E3A8A] dark:text-[#93C5FD]" aria-hidden="true" />
          <span>One-Click Accessibility Profiles</span>
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {ACCESSIBILITY_PRESETS.map((preset) => {
            const active = current.preset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={active}
                data-testid={`a11y-preset-${preset.id}`}
                onClick={() => applyPreset(active ? 'none' : preset.id)}
                className={`rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                  active
                    ? 'border-[#1E3A8A] bg-[#1E3A8A] dark:border-[#2563EB] dark:bg-[#2563EB] text-white'
                    : 'border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] text-[#1C1917] dark:text-[#ECEAE4] hover:border-[#1E3A8A]'
                }`}
              >
                <div className="text-xs font-semibold">{preset.label}</div>
                <p className={`mt-1 text-[11px] leading-snug ${active ? 'text-white/85' : 'text-[#57534E] dark:text-[#A19E95]'}`}>
                  {preset.description}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. App-Wide Visual Contrast, CVD & UI Scaling */}
      <div className="grid grid-cols-1 gap-4 border-t border-[#E5DFD3] dark:border-[#2D3139] pt-5 lg:grid-cols-2">
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1C1917] dark:text-[#ECEAE4]">
            <Eye className="h-3.5 w-3.5 text-[#1E3A8A] dark:text-[#93C5FD]" aria-hidden="true" />
            <span>High-Contrast Mode</span>
          </div>
          <div className="space-y-1.5">
            {CONTRAST_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={current.contrastMode === opt.id}
                data-testid={`a11y-contrast-${opt.id}`}
                onClick={() => patchA11y({ contrastMode: opt.id })}
                className={`flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs cursor-pointer ${
                  current.contrastMode === opt.id
                    ? 'border-[#1E3A8A] bg-[#1E3A8A] text-white dark:bg-[#2563EB]'
                    : 'border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] text-[#1C1917] dark:text-[#ECEAE4]'
                }`}
              >
                <span className="font-medium">{opt.label}</span>
                <span className={`text-[11px] ${current.contrastMode === opt.id ? 'text-white/85' : 'text-[#57534E] dark:text-[#A19E95]'}`}>
                  {opt.note}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1C1917] dark:text-[#ECEAE4]">
            <Eye className="h-3.5 w-3.5 text-[#1E3A8A] dark:text-[#93C5FD]" aria-hidden="true" />
            <span>Color-Vision Deficiency Safe Palettes</span>
          </div>
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {CVD_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={current.colorVisionMode === opt.id}
                data-testid={`a11y-cvd-${opt.id}`}
                onClick={() => patchA11y({ colorVisionMode: opt.id })}
                className={`rounded-lg border px-3 py-2 text-left text-xs cursor-pointer ${
                  current.colorVisionMode === opt.id
                    ? 'border-[#1E3A8A] bg-[#1E3A8A] text-white dark:bg-[#2563EB]'
                    : 'border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] text-[#1C1917] dark:text-[#ECEAE4]'
                }`}
              >
                <div className="font-medium">{opt.label}</div>
                <div className={`text-[10px] mt-0.5 ${current.colorVisionMode === opt.id ? 'text-white/85' : 'text-[#57534E] dark:text-[#A19E95]'}`}>
                  {opt.note}
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* UI Scale + Global Interaction Toggles */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] p-3.5 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="a11y-ui-scale" className="font-semibold text-[#1C1917] dark:text-[#ECEAE4]">
              Interface Text &amp; Control Scale
            </label>
            <span className="font-code tabular-nums text-[#1E3A8A] dark:text-[#93C5FD]">
              {Math.round(current.uiScale * 100)}%
            </span>
          </div>
          <input
            id="a11y-ui-scale"
            data-testid="a11y-ui-scale-slider"
            type="range"
            min={0.9}
            max={1.35}
            step={0.05}
            value={current.uiScale}
            onChange={(e) => patchA11y({ uiScale: Number(e.target.value) })}
            className="w-full accent-[#1E3A8A] dark:accent-[#60A5FA]"
          />
          <p className="text-[11px] text-[#57534E] dark:text-[#A19E95]">
            Adjusts root scale across menus, cards, reader controls, and forms.
          </p>
        </div>

        <div className="space-y-2">
          {[
            {
              key: 'reducedMotion' as const,
              label: 'Reduced Motion (disable page-turn & hover animations)',
              value: current.reducedMotion,
              testId: 'a11y-reduced-motion-toggle',
            },
            {
              key: 'reducedTransparency' as const,
              label: 'Reduced Transparency (solid headers, modals & navigation bars)',
              value: current.reducedTransparency,
              testId: 'a11y-reduced-transparency-toggle',
            },
            {
              key: 'largeTouchTargets' as const,
              label: 'Large Touch Targets (minimum 44×44px buttons & links)',
              value: current.largeTouchTargets,
              testId: 'a11y-touch-targets-toggle',
            },
            {
              key: 'simplifiedInterface' as const,
              label: 'Simplified Distraction-Free Interface Chrome',
              value: current.simplifiedInterface,
              testId: 'a11y-simplified-toggle',
            },
            {
              key: 'ariaLiveReading' as const,
              label: 'Screen-Reader Live Announcements (page & chapter changes)',
              value: current.ariaLiveReading,
              testId: 'a11y-aria-live-toggle',
            },
            {
              key: 'screenReaderStepBar' as const,
              label: 'Screen-Reader / Braille Paragraph Step Bar in Reader',
              value: current.screenReaderStepBar,
              testId: 'a11y-sr-step-bar-toggle',
            },
          ].map((item) => (
            <label
              key={item.key}
              className="flex items-center justify-between gap-3 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-3 py-2 text-xs cursor-pointer"
            >
              <span className="font-medium text-[#1C1917] dark:text-[#ECEAE4]">{item.label}</span>
              <input
                type="checkbox"
                data-testid={item.testId}
                checked={item.value}
                onChange={(e) => patchA11y({ [item.key]: e.target.checked })}
                className="h-4 w-4 rounded border-[#D6CEBE] text-[#1E3A8A]"
              />
            </label>
          ))}
        </div>
      </div>

      {/* 3. Dyslexia Typography, Page Tint & Reading Ruler */}
      <div className="border-t border-[#E5DFD3] dark:border-[#2D3139] pt-5 space-y-4">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1C1917] dark:text-[#ECEAE4]">
          <AlignLeft className="h-3.5 w-3.5 text-[#1E3A8A] dark:text-[#93C5FD]" aria-hidden="true" />
          <span>Dyslexia Typography, Spacing, Tints &amp; Reading Ruler</span>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="a11y-font-select" className="block text-xs text-[#57534E] dark:text-[#A19E95] mb-1">
              Accessible Font Family
            </label>
            <select
              id="a11y-font-select"
              data-testid="a11y-font-select"
              value={current.dyslexiaFont}
              onChange={(e) => patchA11y({ dyslexiaFont: e.target.value as DyslexiaFontChoice })}
              className="w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-3 py-2 text-xs text-[#1C1917] dark:text-[#ECEAE4]"
            >
              {FONT_OPTIONS.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <span className="block text-xs text-[#57534E] dark:text-[#A19E95] mb-1">
              Low-Glare Reading Surface Tint
            </span>
            <div className="flex flex-wrap gap-1.5">
              {TINT_OPTIONS.map((tint) => (
                <button
                  key={tint.id}
                  type="button"
                  aria-pressed={current.pageTint === tint.id}
                  onClick={() => patchA11y({ pageTint: tint.id })}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs cursor-pointer ${
                    current.pageTint === tint.id
                      ? 'border-[#1E3A8A] bg-[#1E3A8A] text-white'
                      : 'border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] text-[#1C1917] dark:text-[#ECEAE4]'
                  }`}
                >
                  <span className={`h-3 w-3 rounded-full border border-black/20 ${tint.swatchClass}`} />
                  <span>{tint.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <div className="flex items-center justify-between text-xs text-[#57534E] dark:text-[#A19E95]">
              <label htmlFor="a11y-letter-spacing">Letter Spacing</label>
              <span className="font-code tabular-nums">{current.letterSpacingEm.toFixed(2)}em</span>
            </div>
            <input
              id="a11y-letter-spacing"
              type="range"
              min={0}
              max={0.14}
              step={0.01}
              value={current.letterSpacingEm}
              onChange={(e) => patchA11y({ letterSpacingEm: Number(e.target.value) })}
              className="mt-2 w-full accent-[#1E3A8A]"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-xs text-[#57534E] dark:text-[#A19E95]">
              <label htmlFor="a11y-word-spacing">Word Spacing</label>
              <span className="font-code tabular-nums">{current.wordSpacingEm.toFixed(2)}em</span>
            </div>
            <input
              id="a11y-word-spacing"
              type="range"
              min={0}
              max={0.35}
              step={0.02}
              value={current.wordSpacingEm}
              onChange={(e) => patchA11y({ wordSpacingEm: Number(e.target.value) })}
              className="mt-2 w-full accent-[#1E3A8A]"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-xs text-[#57534E] dark:text-[#A19E95]">
              <label htmlFor="a11y-ruler-height">Reading Ruler Band</label>
              <span className="font-code tabular-nums">{current.readingRulerHeightPx}px</span>
            </div>
            <input
              id="a11y-ruler-height"
              type="range"
              min={44}
              max={140}
              step={4}
              value={current.readingRulerHeightPx}
              onChange={(e) => patchA11y({ readingRulerHeightPx: Number(e.target.value) })}
              className="mt-2 w-full accent-[#1E3A8A]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <label className="flex items-center justify-between gap-2 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-3 py-2 text-xs cursor-pointer">
            <span>Left-Align Paragraphs</span>
            <input
              type="checkbox"
              checked={current.forceLeftAlign}
              onChange={(e) => patchA11y({ forceLeftAlign: e.target.checked })}
              className="h-4 w-4 rounded border-[#D6CEBE] text-[#1E3A8A]"
            />
          </label>
          <label className="flex items-center justify-between gap-2 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-3 py-2 text-xs cursor-pointer">
            <span>Enable Reading Ruler</span>
            <input
              type="checkbox"
              data-testid="a11y-reading-ruler-toggle"
              checked={current.readingRulerEnabled}
              onChange={(e) => patchA11y({ readingRulerEnabled: e.target.checked })}
              className="h-4 w-4 rounded border-[#D6CEBE] text-[#1E3A8A]"
            />
          </label>
          <label className="flex items-center justify-between gap-2 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-3 py-2 text-xs cursor-pointer">
            <span>Dim Inactive Paragraphs</span>
            <input
              type="checkbox"
              data-testid="a11y-dim-paragraphs-toggle"
              checked={current.dimSurroundingParagraphs}
              onChange={(e) => patchA11y({ dimSurroundingParagraphs: e.target.checked })}
              className="h-4 w-4 rounded border-[#D6CEBE] text-[#1E3A8A]"
            />
          </label>
          <label className="flex items-center justify-between gap-2 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-3 py-2 text-xs cursor-pointer">
            <span>Reading Magnifier Lens</span>
            <input
              type="checkbox"
              data-testid="a11y-magnifier-toggle"
              checked={current.magnifierEnabled}
              onChange={(e) => patchA11y({ magnifierEnabled: e.target.checked })}
              className="h-4 w-4 rounded border-[#D6CEBE] text-[#1E3A8A]"
            />
          </label>
        </div>

        {current.magnifierEnabled && (
          <div className="rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-3.5 py-2.5">
            <div className="flex items-center justify-between text-xs text-[#57534E] dark:text-[#A19E95]">
              <label htmlFor="a11y-magnifier-scale" className="font-medium text-[#1C1917] dark:text-[#ECEAE4]">
                Magnifier Lens Zoom Factor
              </label>
              <span className="font-code tabular-nums text-[#1E3A8A] dark:text-[#93C5FD]">
                {clampMagnifierScale(current.magnifierScale).toFixed(2)}×
              </span>
            </div>
            <input
              id="a11y-magnifier-scale"
              data-testid="a11y-magnifier-scale-slider"
              type="range"
              min={1.15}
              max={2.0}
              step={0.05}
              value={clampMagnifierScale(current.magnifierScale)}
              onChange={(e) => patchA11y({ magnifierScale: clampMagnifierScale(Number(e.target.value)) })}
              className="mt-1.5 w-full accent-[#1E3A8A]"
            />
          </div>
        )}

        {/* Live Reader Experience Example Text Box */}
        <div className="space-y-2 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1C1917] dark:text-[#ECEAE4]">
              <BookOpen className="h-3.5 w-3.5 text-[#1E3A8A] dark:text-[#93C5FD]" aria-hidden="true" />
              <span>Live Reader Experience Preview</span>
            </span>
            <span className="font-code text-[11px] text-[#57534E] dark:text-[#A19E95]">
              {FONT_OPTIONS.find((f) => f.id === current.dyslexiaFont)?.label} ·{' '}
              {TINT_OPTIONS.find((t) => t.id === current.pageTint)?.label} ·{' '}
              {current.letterSpacingEm.toFixed(2)}em / {current.wordSpacingEm.toFixed(2)}em
            </span>
          </div>

          <div
            data-testid="a11y-reading-style-preview"
            data-preview-font={current.dyslexiaFont}
            data-preview-tint={current.pageTint}
            data-preview-ruler={current.readingRulerEnabled ? 'on' : 'off'}
            data-preview-dim={current.dimSurroundingParagraphs ? 'on' : 'off'}
            className={`relative rounded-xl border p-4 sm:p-5 transition-colors overflow-hidden ${previewTintClass}`}
          >
            <div className="mb-2 flex items-center justify-between gap-2 text-[11px] opacity-75">
              <span>Example Passage — Click any paragraph to move focus &amp; reading ruler</span>
              <span className="font-code">
                {previewFontSizePx}px · {previewLineHeight.toFixed(1)}×
              </span>
            </div>

            <div
              className={`space-y-3 ${previewFontClass}`}
              style={{
                fontSize: `${Math.min(22, Math.max(14, previewFontSizePx))}px`,
                lineHeight: previewLineHeight,
                letterSpacing: current.letterSpacingEm > 0 ? `${current.letterSpacingEm}em` : undefined,
                wordSpacing: current.wordSpacingEm > 0 ? `${current.wordSpacingEm}em` : undefined,
                textAlign: current.forceLeftAlign ? 'left' : undefined,
              }}
            >
              {[0, 1, 2].map((idx) => {
                const isFocused = previewFocusedParaIdx === idx;
                const dimmed = current.dimSurroundingParagraphs && !isFocused;
                return (
                  <button
                    key={idx}
                    type="button"
                    aria-pressed={isFocused}
                    onClick={() => setPreviewFocusedParaIdx(idx)}
                    style={
                      current.readingRulerEnabled && isFocused
                        ? { minHeight: `${Math.min(110, Math.max(44, current.readingRulerHeightPx))}px` }
                        : undefined
                    }
                    className={`relative block w-full text-left rounded-lg px-2.5 py-1.5 transition-opacity cursor-pointer ${
                      dimmed ? 'opacity-40' : 'opacity-100'
                    } ${
                      current.readingRulerEnabled && isFocused
                        ? 'bg-[#1E3A8A]/10 dark:bg-[#93C5FD]/15 ring-2 ring-[#1E3A8A]/40 dark:ring-[#93C5FD]/45'
                        : 'hover:bg-black/5 dark:hover:bg-white/5'
                    }`}
                  >
                    {idx === 0 &&
                      'Lantern smoke drifted across the courtyard stones as Lin Shen unrolled the damp parchment.'}
                    {idx === 1 && (
                      <>
                        “Every character left in this archive{' '}
                        <mark className="rounded bg-amber-200/80 dark:bg-amber-500/35 px-1 text-current">
                          remembers the hand
                        </mark>{' '}
                        that copied it,” whispered Master Qiao, tracing the copper seal.
                      </>
                    )}
                    {idx === 2 &&
                      'Outside the veranda, spring rain tapped a steady cadence against the blue roof tiles.'}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* 4. Text-to-Speech Narration & Touch Zones */}
      <div className="border-t border-[#E5DFD3] dark:border-[#2D3139] pt-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1C1917] dark:text-[#ECEAE4]">
            <Volume2 className="h-3.5 w-3.5 text-[#1E3A8A] dark:text-[#93C5FD]" aria-hidden="true" />
            <span>Read-Aloud Narration (Web Speech API) &amp; Touch Zones</span>
          </div>
          <span className="text-[11px] font-code text-[#57534E] dark:text-[#A19E95]">
            {speechSynthSupported ? 'Browser TTS available' : 'TTS unavailable in this browser'}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="flex items-center justify-between gap-2 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-3 py-2 text-xs cursor-pointer">
            <span className="font-medium">Show TTS Audio Bar in Reader</span>
            <input
              type="checkbox"
              data-testid="a11y-tts-toggle"
              checked={current.ttsEnabled}
              onChange={(e) => patchA11y({ ttsEnabled: e.target.checked })}
              className="h-4 w-4 rounded border-[#D6CEBE] text-[#1E3A8A]"
            />
          </label>

          <label className="flex items-center justify-between gap-2 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-3 py-2 text-xs cursor-pointer">
            <span className="font-medium">Live Narration Captions</span>
            <input
              type="checkbox"
              data-testid="a11y-tts-captions-toggle"
              checked={current.ttsCaptionsEnabled}
              onChange={(e) => patchA11y({ ttsCaptionsEnabled: e.target.checked })}
              className="h-4 w-4 rounded border-[#D6CEBE] text-[#1E3A8A]"
            />
          </label>

          <div>
            <div className="flex items-center justify-between text-xs text-[#57534E] dark:text-[#A19E95]">
              <label htmlFor="a11y-tts-rate">Speech Rate</label>
              <span className="font-code tabular-nums">{current.ttsRate.toFixed(1)}×</span>
            </div>
            <input
              id="a11y-tts-rate"
              type="range"
              min={0.6}
              max={1.8}
              step={0.1}
              value={current.ttsRate}
              onChange={(e) => patchA11y({ ttsRate: Number(e.target.value) })}
              className="mt-2 w-full accent-[#1E3A8A]"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-xs text-[#57534E] dark:text-[#A19E95]">
              <label htmlFor="a11y-tts-pitch">Voice Pitch</label>
              <span className="font-code tabular-nums">{current.ttsPitch.toFixed(1)}</span>
            </div>
            <input
              id="a11y-tts-pitch"
              type="range"
              min={0.8}
              max={1.3}
              step={0.1}
              value={current.ttsPitch}
              onChange={(e) => patchA11y({ ttsPitch: Number(e.target.value) })}
              className="mt-2 w-full accent-[#1E3A8A]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <div className="flex items-center justify-between text-xs text-[#57534E] dark:text-[#A19E95]">
              <label htmlFor="a11y-tts-volume">Narration Volume</label>
              <span className="font-code tabular-nums">{Math.round((current.ttsVolume ?? 1) * 100)}%</span>
            </div>
            <input
              id="a11y-tts-volume"
              data-testid="a11y-tts-volume-slider"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={current.ttsVolume ?? 1}
              onChange={(e) => patchA11y({ ttsVolume: Number(e.target.value) })}
              className="mt-2 w-full accent-[#1E3A8A]"
            />
          </div>

          <div>
            <label htmlFor="a11y-tts-voice" className="block text-xs text-[#57534E] dark:text-[#A19E95] mb-1">
              Preferred System / AI Voice
            </label>
            <select
              id="a11y-tts-voice"
              value={current.ttsVoiceName}
              onChange={(e) => patchA11y({ ttsVoiceName: e.target.value })}
              className="w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2.5 py-1.5 text-xs"
            >
              <option value="">System Default Voice</option>
              {availableVoices.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="rounded-xl border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] p-3.5 space-y-3">
          <label className="flex items-center justify-between gap-3 text-xs cursor-pointer">
            <span className="inline-flex items-center gap-1.5 font-medium text-[#1C1917] dark:text-[#ECEAE4]">
              <Hand className="h-3.5 w-3.5 text-[#1E3A8A] dark:text-[#93C5FD]" aria-hidden="true" />
              <span>Customizable Narration Touch Zones (replaces center swipe-turn while enabled)</span>
            </span>
            <input
              type="checkbox"
              data-testid="a11y-narration-zones-toggle"
              checked={current.narrationTouchZones.enabled}
              onChange={(e) =>
                patchA11y({
                  narrationTouchZones: {
                    ...current.narrationTouchZones,
                    enabled: e.target.checked,
                  },
                })
              }
              className="h-4 w-4 rounded border-[#D6CEBE] text-[#1E3A8A]"
            />
          </label>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {(['left', 'center', 'right', 'bottom'] as const).map((zone) => (
              <div key={zone}>
                <label
                  htmlFor={`a11y-zone-${zone}`}
                  className="block text-[11px] capitalize text-[#57534E] dark:text-[#A19E95] mb-1"
                >
                  {zone} Zone
                </label>
                <select
                  id={`a11y-zone-${zone}`}
                  value={current.narrationTouchZones[zone]}
                  onChange={(e) =>
                    patchA11y({
                      narrationTouchZones: {
                        ...current.narrationTouchZones,
                        [zone]: e.target.value as NarrationTouchZoneAction,
                      },
                    })
                  }
                  className="w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FFFFFF] dark:bg-[#1A1C20] px-2 py-1.5 text-xs"
                >
                  {TOUCH_ZONE_ACTIONS.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.label}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 5. Haptic Reading Prototype & Browser Push-to-Talk Voice Commands */}
      <div className="grid grid-cols-1 gap-4 border-t border-[#E5DFD3] dark:border-[#2D3139] pt-5 lg:grid-cols-2">
        <div className="rounded-xl border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1C1917] dark:text-[#ECEAE4]">
              <Vibrate className="h-3.5 w-3.5 text-[#1E3A8A] dark:text-[#93C5FD]" aria-hidden="true" />
              <span>Haptic Reading Feedback (Web Vibration API)</span>
            </span>
            <input
              type="checkbox"
              data-testid="a11y-haptics-toggle"
              aria-label="Enable haptic feedback pulses"
              checked={current.hapticsEnabled}
              onChange={(e) => patchA11y({ hapticsEnabled: e.target.checked })}
              className="h-4 w-4 rounded border-[#D6CEBE] text-[#1E3A8A]"
            />
          </div>

          {/* Per-Gesture Haptic Sensation Toggles */}
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
            <label className="flex items-center justify-between gap-2 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FFFFFF] dark:bg-[#1A1C20] px-2.5 py-2 text-xs cursor-pointer">
              <span className="font-medium text-[#1C1917] dark:text-[#ECEAE4]">Scroll Cadence</span>
              <input
                type="checkbox"
                data-testid="a11y-haptic-scroll-toggle"
                aria-label="Haptic pulse while scrolling"
                checked={current.hapticTriggers.scroll}
                onChange={(e) => toggleHapticTrigger('scroll', e.target.checked)}
                className="h-4 w-4 rounded border-[#D6CEBE] text-[#1E3A8A]"
              />
            </label>

            <label className="flex items-center justify-between gap-2 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FFFFFF] dark:bg-[#1A1C20] px-2.5 py-2 text-xs cursor-pointer">
              <span className="font-medium text-[#1C1917] dark:text-[#ECEAE4]">Page Swipes</span>
              <input
                type="checkbox"
                data-testid="a11y-haptic-swipe-toggle"
                aria-label="Haptic pulse when swiping or turning pages"
                checked={current.hapticTriggers.pageSwipe}
                onChange={(e) => toggleHapticTrigger('pageSwipe', e.target.checked)}
                className="h-4 w-4 rounded border-[#D6CEBE] text-[#1E3A8A]"
              />
            </label>

            <label className="flex items-center justify-between gap-2 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FFFFFF] dark:bg-[#1A1C20] px-2.5 py-2 text-xs cursor-pointer">
              <span className="font-medium text-[#1C1917] dark:text-[#ECEAE4]">Highlight Text</span>
              <input
                type="checkbox"
                data-testid="a11y-haptic-highlight-toggle"
                aria-label="Haptic pulse when highlighting text"
                checked={current.hapticTriggers.highlight}
                onChange={(e) => toggleHapticTrigger('highlight', e.target.checked)}
                className="h-4 w-4 rounded border-[#D6CEBE] text-[#1E3A8A]"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'subtle', label: 'Subtle Tap' },
                { id: 'morse-rhythm', label: 'Morse Cadence' },
                { id: 'braille-pulse', label: 'Braille Rhythm' },
              ] as const
            ).map((mode) => (
              <button
                key={mode.id}
                type="button"
                aria-pressed={current.hapticPatternMode === mode.id}
                onClick={() => patchA11y({ hapticPatternMode: mode.id })}
                className={`rounded-lg border px-2.5 py-1 text-xs cursor-pointer ${
                  current.hapticPatternMode === mode.id
                    ? 'border-[#1E3A8A] bg-[#1E3A8A] text-white'
                    : 'border-[#E5DFD3] dark:border-[#2D3139] bg-[#FFFFFF] dark:bg-[#1A1C20]'
                }`}
              >
                {mode.label}
              </button>
            ))}

            <div className="inline-flex items-center gap-1 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FFFFFF] dark:bg-[#1A1C20] p-0.5">
              {(['relaxed', 'normal', 'crisp'] as HapticSpeed[]).map((spd) => (
                <button
                  key={spd}
                  type="button"
                  data-testid={`a11y-haptic-speed-${spd}`}
                  aria-pressed={current.hapticSpeed === spd}
                  onClick={() => patchA11y({ hapticSpeed: spd })}
                  className={`rounded px-2 py-0.5 text-[11px] font-medium capitalize cursor-pointer ${
                    current.hapticSpeed === spd
                      ? 'bg-[#1E3A8A] text-white'
                      : 'text-[#57534E] dark:text-[#A19E95]'
                  }`}
                >
                  {spd}
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={!vibrateSupported}
              onClick={() => handleTestHaptic('page-turn')}
              className="rounded-lg border border-[#1E3A8A] px-2.5 py-1 text-xs font-medium text-[#1E3A8A] dark:text-[#93C5FD] disabled:opacity-45 cursor-pointer"
            >
              Test Page
            </button>
            <button
              type="button"
              disabled={!vibrateSupported}
              onClick={() => handleTestHaptic('scroll-step')}
              className="rounded-lg border border-[#1E3A8A] px-2.5 py-1 text-xs font-medium text-[#1E3A8A] dark:text-[#93C5FD] disabled:opacity-45 cursor-pointer"
            >
              Test Scroll
            </button>
            <button
              type="button"
              disabled={!vibrateSupported}
              onClick={() => handleTestHaptic('highlight')}
              className="rounded-lg border border-[#1E3A8A] px-2.5 py-1 text-xs font-medium text-[#1E3A8A] dark:text-[#93C5FD] disabled:opacity-45 cursor-pointer"
            >
              Test Highlight
            </button>
          </div>

          <p className="text-[11px] text-[#57534E] dark:text-[#A19E95]" data-testid="haptic-capability-note">
            {vibrateSupported
              ? 'Browser Vibration API detected (Android Chromium devices vibrate on enabled scroll, page swipe, and text highlight sensations). '
              : 'Navigator.vibrate is unavailable in iOS Safari and most desktop browsers (experimental cadence only). '}
            Semantic landmarks, ARIA live regions, and keyboard/touch controls prioritize{' '}
            <strong className="font-semibold text-[#1C1917] dark:text-[#ECEAE4]">
              Android TalkBack, iOS VoiceOver, and supported external refreshable Braille displays
            </strong>
            ; native multi-dot tactile Braille pins cannot be driven directly from standard browser pages.
          </p>
        </div>

        <div className="rounded-xl border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1C1917] dark:text-[#ECEAE4]">
              <Mic className="h-3.5 w-3.5 text-[#1E3A8A] dark:text-[#93C5FD]" aria-hidden="true" />
              <span>Push-to-Talk Browser Voice Commands</span>
            </span>
            <input
              type="checkbox"
              data-testid="a11y-voice-commands-toggle"
              aria-label="Enable push-to-talk browser voice command bar"
              checked={current.voiceCommandsEnabled}
              onChange={(e) => patchA11y({ voiceCommandsEnabled: e.target.checked })}
              className="h-4 w-4 rounded border-[#D6CEBE] text-[#1E3A8A]"
            />
          </div>

          <p className="text-[11px] text-[#57534E] dark:text-[#A19E95]" data-testid="voice-command-disclosure">
            {speechRecSupported
              ? 'Uses browser SpeechRecognition (your browser sends audio to its speech service only while you press Push-to-Talk) plus a local typed-command bar. Not connected to Siri, Alexa, or Bixby.'
              : 'Live microphone SpeechRecognition is unavailable in this browser; enabling this adds a keyboard-friendly local command bar ("next page", "read aloud", "bookmark", "open community").'}
          </p>
          <div className="flex items-center gap-1.5 text-[11px] text-[#57534E] dark:text-[#A19E95]">
            <Ear className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Supports: Next/Previous page, Read aloud, Pause, Stop, Reading ruler, Bookmark, Open Home/Library/Community.</span>
          </div>
        </div>
      </div>

      {/* 6. iPhone / Android Eye-Tracked Bi-Directional Auto-Scroll */}
      <div className="rounded-xl border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Eye className="h-4 w-4 text-[#1E3A8A] dark:text-[#93C5FD]" aria-hidden="true" />
            <span className="text-xs font-semibold text-[#1C1917] dark:text-[#ECEAE4]">
              Eye-Tracked Auto-Scroll (Up &amp; Down)
            </span>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
            <span>Enable in Reader</span>
            <input
              type="checkbox"
              data-testid="a11y-eye-scroll-toggle"
              checked={current.eyeTrackingScroll.enabled}
              onChange={(e) =>
                patchA11y({
                  eyeTrackingScroll: {
                    ...current.eyeTrackingScroll,
                    enabled: e.target.checked,
                    inputMode:
                      e.target.checked &&
                      eyePlatform.platform === 'android' &&
                      current.eyeTrackingScroll.inputMode === 'pointer-dwell'
                        ? 'camera-gaze'
                        : current.eyeTrackingScroll.inputMode,
                  },
                })
              }
              className="h-4 w-4 rounded border-[#D6CEBE] text-[#1E3A8A]"
            />
          </label>
        </div>

        <p
          data-testid="a11y-eye-platform-notice"
          className={`rounded-lg border px-3 py-2 text-[11px] leading-snug ${
            eyePlatform.platform === 'android'
              ? 'border-amber-300 bg-amber-50/70 text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200'
              : 'border-[#E5DFD3] bg-[#FFFFFF] text-[#57534E] dark:border-[#2D3139] dark:bg-[#1A1C20] dark:text-[#A19E95]'
          }`}
        >
          <strong className="font-semibold">Detected Device ({eyePlatform.label}):</strong>{' '}
          {eyePlatform.guidance}
        </p>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <span className="block text-[11px] text-[#57534E] dark:text-[#A19E95] mb-1">
              Tracking Source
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
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  data-testid={`a11y-eye-input-${m.id}`}
                  aria-pressed={current.eyeTrackingScroll.inputMode === m.id}
                  onClick={() =>
                    patchA11y({
                      eyeTrackingScroll: { ...current.eyeTrackingScroll, inputMode: m.id },
                    })
                  }
                  className={`flex-1 rounded py-1 text-[11px] font-medium cursor-pointer ${
                    current.eyeTrackingScroll.inputMode === m.id
                      ? 'bg-[#1E3A8A] text-white'
                      : 'text-[#57534E] dark:text-[#A19E95]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="block text-[11px] text-[#57534E] dark:text-[#A19E95] mb-1">
              Scroll Direction
            </span>
            <div className="flex gap-1 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FFFFFF] dark:bg-[#1A1C20] p-0.5">
              {(
                [
                  { id: 'bidirectional', label: 'Up & Down' },
                  { id: 'down-only', label: 'Down Only' },
                ] as Array<{ id: EyeTrackingDirectionMode; label: string }>
              ).map((d) => (
                <button
                  key={d.id}
                  type="button"
                  aria-pressed={current.eyeTrackingScroll.directionMode === d.id}
                  onClick={() =>
                    patchA11y({
                      eyeTrackingScroll: { ...current.eyeTrackingScroll, directionMode: d.id },
                    })
                  }
                  className={`flex-1 rounded py-1 text-[11px] font-medium cursor-pointer ${
                    current.eyeTrackingScroll.directionMode === d.id
                      ? 'bg-[#1E3A8A] text-white'
                      : 'text-[#57534E] dark:text-[#A19E95]'
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="block text-[11px] text-[#57534E] dark:text-[#A19E95] mb-1">
              Sensitivity &amp; Zone Width
            </span>
            <div className="flex gap-1 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FFFFFF] dark:bg-[#1A1C20] p-0.5">
              {(['gentle', 'balanced', 'responsive'] as EyeTrackingSensitivity[]).map((sens) => (
                <button
                  key={sens}
                  type="button"
                  aria-pressed={current.eyeTrackingScroll.sensitivity === sens}
                  onClick={() =>
                    patchA11y({
                      eyeTrackingScroll: { ...current.eyeTrackingScroll, sensitivity: sens },
                    })
                  }
                  className={`flex-1 rounded py-1 text-[11px] font-medium capitalize cursor-pointer ${
                    current.eyeTrackingScroll.sensitivity === sens
                      ? 'bg-[#1E3A8A] text-white'
                      : 'text-[#57534E] dark:text-[#A19E95]'
                  }`}
                >
                  {sens === 'responsive' ? 'High' : sens === 'balanced' ? 'Norm' : 'Gentle'}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 items-center">
          <div>
            <div className="flex items-center justify-between text-xs text-[#57534E] dark:text-[#A19E95]">
              <label htmlFor="a11y-eye-dwell">Dwell Delay</label>
              <span className="font-code tabular-nums">{current.eyeTrackingScroll.dwellMs}ms</span>
            </div>
            <input
              id="a11y-eye-dwell"
              type="range"
              min={180}
              max={800}
              step={20}
              value={current.eyeTrackingScroll.dwellMs}
              onChange={(e) =>
                patchA11y({
                  eyeTrackingScroll: {
                    ...current.eyeTrackingScroll,
                    dwellMs: Number(e.target.value),
                  },
                })
              }
              className="mt-1.5 w-full accent-[#1E3A8A]"
            />
          </div>

          <label className="flex items-center justify-between gap-2 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FFFFFF] dark:bg-[#1A1C20] px-3 py-2 text-xs cursor-pointer">
            <span>Tap Screen to Pause</span>
            <input
              type="checkbox"
              data-testid="a11y-eye-pause-tap-toggle"
              checked={current.eyeTrackingScroll.pauseOnTap}
              onChange={(e) =>
                patchA11y({
                  eyeTrackingScroll: {
                    ...current.eyeTrackingScroll,
                    pauseOnTap: e.target.checked,
                  },
                })
              }
              className="h-4 w-4 rounded border-[#D6CEBE] text-[#1E3A8A]"
            />
          </label>

          <label className="flex items-center justify-between gap-2 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FFFFFF] dark:bg-[#1A1C20] px-3 py-2 text-xs cursor-pointer">
            <span>Show Gaze Edge Guides</span>
            <input
              type="checkbox"
              checked={current.eyeTrackingScroll.showEdgeZonesGuide}
              onChange={(e) =>
                patchA11y({
                  eyeTrackingScroll: {
                    ...current.eyeTrackingScroll,
                    showEdgeZonesGuide: e.target.checked,
                  },
                })
              }
              className="h-4 w-4 rounded border-[#D6CEBE] text-[#1E3A8A]"
            />
          </label>
        </div>

        <p className="text-[11px] text-[#57534E] dark:text-[#A19E95]" data-testid="eye-tracking-disclosure">
          Supports PC Camera (desktop/laptop webcam gaze tracking), iOS 18+ Accessibility → Eye Tracking, or Pointer Dwell. Camera frames are analyzed strictly locally in your browser and never leave your device. A Play/Pause &amp; Calibrate control appears at the bottom-left of the reader whenever paused or active.
        </p>
      </div>
    </section>
  );
}
