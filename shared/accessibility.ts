import type {
  AccessibilityPresetId,
  AccessibilitySettings,
  NarrationTouchZoneAction,
} from './types';

export const DEFAULT_ACCESSIBILITY_SETTINGS: AccessibilitySettings = {
  preset: 'none',
  uiScale: 1,
  contrastMode: 'standard',
  colorVisionMode: 'none',
  reducedMotion: false,
  reducedTransparency: false,
  simplifiedInterface: false,
  largeTouchTargets: false,
  dyslexiaFont: 'default',
  letterSpacingEm: 0,
  wordSpacingEm: 0,
  forceLeftAlign: false,
  pageTint: 'default',
  readingRulerEnabled: false,
  readingRulerHeightPx: 72,
  dimSurroundingParagraphs: false,
  magnifierEnabled: false,
  magnifierScale: 1.35,
  ariaLiveReading: true,
  screenReaderStepBar: false,
  ttsEnabled: false,
  ttsRate: 1.0,
  ttsPitch: 1.0,
  ttsVolume: 1.0,
  ttsCaptionsEnabled: true,
  ttsVoiceName: '',
  narrationTouchZones: {
    enabled: false,
    left: 'rewind',
    center: 'pause-resume',
    right: 'fast-forward',
    bottom: 'stop',
  },
  hapticsEnabled: false,
  hapticPatternMode: 'subtle',
  hapticSpeed: 'normal',
  hapticTriggers: {
    scroll: false,
    pageSwipe: true,
    highlight: true,
  },
  voiceCommandsEnabled: false,
  highlightHoldSensitivity: 'balanced',
  glossaryTapSensitivity: 'balanced',
  readerPopupSensitivity: 'balanced',
  eyeTrackingScroll: {
    enabled: false,
    inputMode: 'pointer-dwell',
    directionMode: 'bidirectional',
    sensitivity: 'balanced',
    dwellMs: 360,
    pauseOnTap: true,
    pauseOnManualScroll: true,
    showEdgeZonesGuide: true,
  },
};

export function mergeAccessibilitySettings(
  partial?: Partial<AccessibilitySettings> | null
): AccessibilitySettings {
  if (!partial) {
    return {
      ...DEFAULT_ACCESSIBILITY_SETTINGS,
      narrationTouchZones: { ...DEFAULT_ACCESSIBILITY_SETTINGS.narrationTouchZones },
      hapticTriggers: { ...DEFAULT_ACCESSIBILITY_SETTINGS.hapticTriggers },
      eyeTrackingScroll: { ...DEFAULT_ACCESSIBILITY_SETTINGS.eyeTrackingScroll },
    };
  }
  return {
    ...DEFAULT_ACCESSIBILITY_SETTINGS,
    ...partial,
    narrationTouchZones: {
      ...DEFAULT_ACCESSIBILITY_SETTINGS.narrationTouchZones,
      ...(partial.narrationTouchZones ?? {}),
    },
    hapticTriggers: {
      ...DEFAULT_ACCESSIBILITY_SETTINGS.hapticTriggers,
      ...(partial.hapticTriggers ?? {}),
    },
    eyeTrackingScroll: {
      ...DEFAULT_ACCESSIBILITY_SETTINGS.eyeTrackingScroll,
      ...(partial.eyeTrackingScroll ?? {}),
    },
  };
}

export interface AccessibilityPresetDefinition {
  id: Exclude<AccessibilityPresetId, 'none'>;
  label: string;
  description: string;
  patch: Partial<AccessibilitySettings>;
}

export const ACCESSIBILITY_PRESETS: AccessibilityPresetDefinition[] = [
  {
    id: 'dyslexia-friendly',
    label: 'Dyslexia Friendly',
    description:
      'Atkinson/accessible sans typography, wider letter & word spacing, left alignment, and soft cream paper tint.',
    patch: {
      preset: 'dyslexia-friendly',
      dyslexiaFont: 'atkinson',
      letterSpacingEm: 0.05,
      wordSpacingEm: 0.14,
      forceLeftAlign: true,
      pageTint: 'cream',
      readingRulerEnabled: true,
    },
  },
  {
    id: 'easy-reading',
    label: 'Easy Reading',
    description:
      'Focus reading ruler, dimmed surrounding paragraphs, slightly enlarged controls, and calmer contrast.',
    patch: {
      preset: 'easy-reading',
      uiScale: 1.08,
      readingRulerEnabled: true,
      dimSurroundingParagraphs: true,
      largeTouchTargets: true,
      pageTint: 'soft-blue',
    },
  },
  {
    id: 'large-print',
    label: 'Large Print',
    description:
      'Scales controls, buttons, and labels to 125% with high-contrast boundaries and large touch targets.',
    patch: {
      preset: 'large-print',
      uiScale: 1.25,
      largeTouchTargets: true,
      contrastMode: 'high-contrast-light',
      forceLeftAlign: true,
    },
  },
  {
    id: 'reduced-distraction',
    label: 'Reduced Distraction',
    description:
      'Disables animations, activates simplified interface chrome, and dims surrounding paragraphs while reading.',
    patch: {
      preset: 'reduced-distraction',
      reducedMotion: true,
      simplifiedInterface: true,
      dimSurroundingParagraphs: true,
    },
  },
];

export function applyAccessibilityPreset(
  current: AccessibilitySettings,
  presetId: AccessibilityPresetId
): AccessibilitySettings {
  if (presetId === 'none') {
    return mergeAccessibilitySettings(null);
  }
  const preset = ACCESSIBILITY_PRESETS.find((p) => p.id === presetId);
  if (!preset) return mergeAccessibilitySettings(current);
  return mergeAccessibilitySettings({
    ...DEFAULT_ACCESSIBILITY_SETTINGS,
    ...preset.patch,
  });
}

export interface HtmlAccessibilityAttributes {
  'data-a11y-contrast': AccessibilitySettings['contrastMode'];
  'data-a11y-cvd': AccessibilitySettings['colorVisionMode'];
  'data-a11y-reduced-motion': 'true' | 'false';
  'data-a11y-reduced-transparency': 'true' | 'false';
  'data-a11y-simplified': 'true' | 'false';
  'data-a11y-touch-targets': 'true' | 'false';
  '--a11y-ui-scale': string;
}

export function getHtmlAccessibilityAttributes(
  settings: AccessibilitySettings
): HtmlAccessibilityAttributes {
  const clampedScale = Math.min(1.35, Math.max(0.9, settings.uiScale || 1));
  return {
    'data-a11y-contrast': settings.contrastMode,
    'data-a11y-cvd': settings.colorVisionMode,
    'data-a11y-reduced-motion': settings.reducedMotion ? 'true' : 'false',
    'data-a11y-reduced-transparency': settings.reducedTransparency ? 'true' : 'false',
    'data-a11y-simplified': settings.simplifiedInterface ? 'true' : 'false',
    'data-a11y-touch-targets': settings.largeTouchTargets ? 'true' : 'false',
    '--a11y-ui-scale': clampedScale.toFixed(2),
  };
}

export function clampMagnifierScale(scale?: number | null): number {
  if (typeof scale !== 'number' || Number.isNaN(scale)) return 1.35;
  return Number(Math.min(2.0, Math.max(1.15, scale)).toFixed(2));
}

export function resolveParagraphStepIndex(params: {
  currentIndex: number;
  delta: -1 | 1;
  totalParagraphs: number;
}): number {
  if (params.totalParagraphs <= 0) return 0;
  return Math.min(params.totalParagraphs - 1, Math.max(0, params.currentIndex + params.delta));
}

export function resolveNarrationTouchZoneAction(params: {
  xRatio: number; // 0..1 within reading container
  yRatio: number; // 0..1 within reading container
  config: AccessibilitySettings['narrationTouchZones'];
}): NarrationTouchZoneAction {
  if (!params.config.enabled) return 'none';
  if (params.yRatio >= 0.78) return params.config.bottom;
  if (params.xRatio <= 0.28) return params.config.left;
  if (params.xRatio >= 0.72) return params.config.right;
  return params.config.center;
}

export type HapticPulseEvent =
  | 'page-turn'
  | 'chapter-boundary'
  | 'bookmark'
  | 'scroll-step'
  | 'highlight';

/**
 * Generates deterministic vibration cadence arrays (ms on/off) for Navigator.vibrate prototypes.
 * - subtle: crisp single tap
 * - morse-rhythm: Morse-inspired short/long pulse rhythm representing chapter/page turn
 * - braille-pulse: 2-cell rhythmic tactile marker pattern
 */
export function buildHapticPulsePattern(
  mode: AccessibilitySettings['hapticPatternMode'],
  event: HapticPulseEvent,
  speed: AccessibilitySettings['hapticSpeed'] = 'normal'
): number[] {
  let base: number[];
  if (mode === 'subtle') {
    if (event === 'scroll-step') base = [12];
    else if (event === 'highlight') base = [22];
    else base = event === 'chapter-boundary' ? [24, 40, 24] : [18];
  } else if (mode === 'morse-rhythm') {
    // 'N' (- .) for page turn, 'C' (- . - .) for chapter boundary, 'B' (- . . .) for bookmark
    if (event === 'chapter-boundary') base = [75, 40, 25, 40, 75, 40, 25];
    else if (event === 'bookmark') base = [75, 40, 25, 40, 25, 40, 25];
    else if (event === 'scroll-step') base = [18, 28, 12];
    else if (event === 'highlight') base = [24, 34, 52];
    else base = [65, 45, 25];
  } else {
    // braille-pulse: dot (22ms) / raised cell pause rhythm
    if (event === 'chapter-boundary') base = [22, 35, 22, 35, 55, 35, 22];
    else if (event === 'bookmark') base = [22, 35, 55, 35, 22];
    else if (event === 'scroll-step') base = [14, 24, 14];
    else if (event === 'highlight') base = [22, 28, 22, 28, 42];
    else base = [22, 40, 22];
  }

  const factor = speed === 'relaxed' ? 1.35 : speed === 'crisp' ? 0.72 : 1;
  if (factor === 1) return base;
  return base.map((ms) => Math.max(8, Math.round(ms * factor)));
}

export function shouldTriggerScrollHaptic(params: {
  scrollY: number;
  lastPulseScrollY: number;
  nowMs: number;
  lastPulseAtMs: number;
  stepPx?: number;
  cooldownMs?: number;
}): boolean {
  const stepPx = params.stepPx ?? 260;
  const cooldownMs = params.cooldownMs ?? 220;
  if (params.nowMs - params.lastPulseAtMs < cooldownMs) return false;
  return Math.abs(params.scrollY - params.lastPulseScrollY) >= stepPx;
}

export type VoiceCommandIntent =
  | { type: 'next-page' }
  | { type: 'prev-page' }
  | { type: 'start-tts' }
  | { type: 'pause-tts' }
  | { type: 'stop-tts' }
  | { type: 'toggle-ruler' }
  | { type: 'bookmark' }
  | { type: 'navigate'; route: 'home' | 'library' | 'bookmarks' | 'settings' | 'community' }
  | { type: 'unknown'; transcript: string };

/**
 * Parses spoken or typed accessibility voice commands strictly locally in the browser.
 * Does NOT claim external Siri/Alexa/Bixby/Google Assistant OS integration.
 */
export function parseVoiceCommandTranscript(raw: string): VoiceCommandIntent {
  const clean = raw.trim().toLowerCase();
  if (!clean) return { type: 'unknown', transcript: raw };

  if (/\b(next|forward|turn page)\b/.test(clean)) return { type: 'next-page' };
  if (/\b(previous|prev|back page|go back)\b/.test(clean)) return { type: 'prev-page' };
  if (/\b(read aloud|start reading|speak|play audio|narrate)\b/.test(clean)) {
    return { type: 'start-tts' };
  }
  if (/\b(pause|hold on)\b/.test(clean)) return { type: 'pause-tts' };
  if (/\b(stop reading|stop audio|silence|mute)\b/.test(clean)) return { type: 'stop-tts' };
  if (/\b(reading ruler|ruler)\b/.test(clean)) return { type: 'toggle-ruler' };
  if (/\b(bookmark|save position|mark page)\b/.test(clean)) return { type: 'bookmark' };
  if (/\b(open home|go home|home)\b/.test(clean)) return { type: 'navigate', route: 'home' };
  if (/\b(open library|library)\b/.test(clean)) return { type: 'navigate', route: 'library' };
  if (/\b(open bookmarks|bookmarks)\b/.test(clean)) {
    return { type: 'navigate', route: 'bookmarks' };
  }
  if (/\b(open settings|accessibility|settings)\b/.test(clean)) {
    return { type: 'navigate', route: 'settings' };
  }
  if (/\b(open community|chat|groups)\b/.test(clean)) {
    return { type: 'navigate', route: 'community' };
  }

  return { type: 'unknown', transcript: raw };
}

export interface InteractionSensitivityThresholds {
  holdMs: number;
  tapMoveTolerancePx: number;
  surfaceTapMovePx: number;
  swipeThresholdPx: number;
}

export function resolveSensitivityThresholds(
  a11y?: Partial<AccessibilitySettings> | null
): InteractionSensitivityThresholds {
  const holdMode = a11y?.highlightHoldSensitivity ?? 'balanced';
  const glossaryMode = a11y?.glossaryTapSensitivity ?? 'balanced';
  const popupMode = a11y?.readerPopupSensitivity ?? 'balanced';

  const holdMs = holdMode === 'quick' ? 200 : holdMode === 'deliberate' ? 540 : 340;
  const tapMoveTolerancePx =
    glossaryMode === 'sensitive' ? 20 : glossaryMode === 'deliberate' ? 6 : 12;
  const surfaceTapMovePx =
    popupMode === 'sensitive' ? 14 : popupMode === 'deliberate' ? 5 : 8;
  const swipeThresholdPx =
    popupMode === 'sensitive' ? 28 : popupMode === 'deliberate' ? 64 : 42;

  return {
    holdMs,
    tapMoveTolerancePx,
    surfaceTapMovePx,
    swipeThresholdPx,
  };
}

export interface EyeTrackingScrollCommand {
  direction: -1 | 0 | 1;
  speedPxPerSec: number;
  zoneLabel: 'up-zone' | 'neutral' | 'down-zone';
  topThresholdRatio: number;
  bottomThresholdRatio: number;
}

/**
 * Resolves vertical gaze / iOS Eye-Tracking cursor ratio (0 = top, 1 = bottom)
 * into bi-directional scroll velocity and active reading zone.
 */
export function resolveEyeTrackingScrollCommand(params: {
  yRatio: number;
  config: AccessibilitySettings['eyeTrackingScroll'];
}): EyeTrackingScrollCommand {
  const { yRatio, config } = params;
  const clampedY = Math.min(1, Math.max(0, yRatio));

  const topThresholdRatio =
    config.sensitivity === 'responsive' ? 0.28 : config.sensitivity === 'gentle' ? 0.16 : 0.22;
  const bottomThresholdRatio =
    config.sensitivity === 'responsive' ? 0.64 : config.sensitivity === 'gentle' ? 0.78 : 0.7;
  const maxSpeed =
    config.sensitivity === 'responsive' ? 76 : config.sensitivity === 'gentle' ? 28 : 48;

  if (config.directionMode === 'bidirectional' && clampedY <= topThresholdRatio) {
    const depth = (topThresholdRatio - clampedY) / Math.max(0.05, topThresholdRatio);
    const speedPxPerSec = Math.round(Math.max(14, maxSpeed * (0.45 + 0.55 * depth)));
    return {
      direction: -1,
      speedPxPerSec,
      zoneLabel: 'up-zone',
      topThresholdRatio,
      bottomThresholdRatio,
    };
  }

  if (clampedY >= bottomThresholdRatio) {
    const depth = (clampedY - bottomThresholdRatio) / Math.max(0.05, 1 - bottomThresholdRatio);
    const speedPxPerSec = Math.round(Math.max(14, maxSpeed * (0.45 + 0.55 * depth)));
    return {
      direction: 1,
      speedPxPerSec,
      zoneLabel: 'down-zone',
      topThresholdRatio,
      bottomThresholdRatio,
    };
  }

  return {
    direction: 0,
    speedPxPerSec: 0,
    zoneLabel: 'neutral',
    topThresholdRatio,
    bottomThresholdRatio,
  };
}

export type EyeTrackingPlatformKind = 'ios' | 'android' | 'desktop';

export interface EyeTrackingPlatformInfo {
  platform: EyeTrackingPlatformKind;
  supportsAppleEyeCursor: boolean;
  recommendedInputMode: AccessibilitySettings['eyeTrackingScroll']['inputMode'];
  label: string;
  guidance: string;
}

/**
 * Detects whether the current device is iOS/iPadOS (which supports Apple iOS 18+ Accessibility Eye Tracking Cursor),
 * Android (which does not provide Apple's Eye Tracking Cursor), or Desktop.
 */
export function detectEyeTrackingPlatform(
  userAgent?: string,
  maxTouchPoints = 0
): EyeTrackingPlatformInfo {
  const ua = (
    userAgent ??
    (typeof navigator !== 'undefined' ? navigator.userAgent : '')
  ).toLowerCase();

  if (/android/.test(ua)) {
    return {
      platform: 'android',
      supportsAppleEyeCursor: false,
      recommendedInputMode: 'camera-gaze',
      label: 'Android Phone / Tablet',
      guidance:
        'Android detected: iOS Accessibility Eye Cursor is iPhone/iPad-only. Front Camera gaze assist is recommended on Android, or move/tap within the top or bottom reading zones after pressing Play.',
    };
  }

  const isIos =
    /iphone|ipad|ipod/.test(ua) || (/macintosh/.test(ua) && maxTouchPoints > 1);
  if (isIos) {
    return {
      platform: 'ios',
      supportsAppleEyeCursor: true,
      recommendedInputMode: 'pointer-dwell',
      label: 'iPhone / iPad (iOS)',
      guidance:
        'iOS device detected: works with iOS 18+ Settings → Accessibility → Eye Tracking or on-device Front Camera gaze.',
    };
  }

  return {
    platform: 'desktop',
    supportsAppleEyeCursor: false,
    recommendedInputMode: 'pointer-dwell',
    label: 'PC / Desktop Browser',
    guidance:
      'PC / Desktop detected: choose Pointer Dwell or PC Camera (Webcam) Eye Tracking to scroll up and down hands-free using your webcam.',
  };
}

export function resolveEffectiveEyeInputMode(
  configured: AccessibilitySettings['eyeTrackingScroll']['inputMode'],
  platformInfo: EyeTrackingPlatformInfo
): AccessibilitySettings['eyeTrackingScroll']['inputMode'] {
  if (platformInfo.platform === 'android' && configured === 'pointer-dwell') {
    return 'camera-gaze';
  }
  return configured;
}

const SPEECH_LANG_MAP: Record<string, string> = {
  en: 'en-US',
  zh: 'zh-CN',
  ja: 'ja-JP',
  ko: 'ko-KR',
  es: 'es-ES',
  fr: 'fr-FR',
  de: 'de-DE',
  pt: 'pt-BR',
  ru: 'ru-RU',
  ar: 'ar-SA',
  hi: 'hi-IN',
  it: 'it-IT',
  vi: 'vi-VN',
  th: 'th-TH',
  id: 'id-ID',
  tr: 'tr-TR',
  pl: 'pl-PL',
  nl: 'nl-NL',
  uk: 'uk-UA',
};

export function resolveSpeechBcp47Lang(lang?: string | null): string {
  const clean = (lang ?? '').trim();
  if (!clean) return 'en-US';
  if (clean.includes('-')) return clean;
  return SPEECH_LANG_MAP[clean.toLowerCase()] ?? clean;
}

/**
 * Splits long passages into sentence-aware chunks <= maxLen characters so Chrome/Safari
 * SpeechSynthesis does not silently stall mid-paragraph.
 */
export function splitSpeechChunks(text: string, maxLen = 180): string[] {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (!normalized) return [];
  if (normalized.length <= maxLen) return [normalized];

  const sentenceMatches = normalized.match(/[^.!?。！？；;\n]+[.!?。！？；;]?/g) ?? [normalized];
  const chunks: string[] = [];
  let buffer = '';

  for (const rawSentence of sentenceMatches) {
    const sentence = rawSentence.trim();
    if (!sentence) continue;

    if (sentence.length > maxLen) {
      if (buffer) {
        chunks.push(buffer);
        buffer = '';
      }
      // Split oversized clause along spaces or fixed window for CJK
      let remaining = sentence;
      while (remaining.length > maxLen) {
        let cut = remaining.lastIndexOf(' ', maxLen);
        if (cut < Math.floor(maxLen * 0.45)) {
          cut = maxLen;
        }
        chunks.push(remaining.slice(0, cut).trim());
        remaining = remaining.slice(cut).trim();
      }
      if (remaining) buffer = remaining;
      continue;
    }

    if (!buffer) {
      buffer = sentence;
    } else if (buffer.length + 1 + sentence.length <= maxLen) {
      buffer = `${buffer} ${sentence}`;
    } else {
      chunks.push(buffer);
      buffer = sentence;
    }
  }

  if (buffer) {
    chunks.push(buffer);
  }
  return chunks;
}

export function selectBestSpeechVoice<
  T extends { name: string; lang: string; default?: boolean },
>(voices: T[], preferredVoiceName: string, bcp47Lang: string): T | null {
  if (!voices || voices.length === 0) return null;
  if (preferredVoiceName) {
    const exactPreferred = voices.find((v) => v.name === preferredVoiceName);
    if (exactPreferred) return exactPreferred;
  }
  const targetLower = bcp47Lang.toLowerCase();
  const baseLang = targetLower.split('-')[0];
  return (
    voices.find((v) => v.lang?.toLowerCase() === targetLower) ??
    voices.find((v) => v.lang?.toLowerCase().startsWith(`${baseLang}-`) || v.lang?.toLowerCase() === baseLang) ??
    voices.find((v) => v.default) ??
    voices[0] ??
    null
  );
}

export type EffectiveReadingFontKey =
  | 'serif'
  | 'sans'
  | 'lexend'
  | 'atkinson'
  | 'opendyslexic-fallback';

/**
 * Resolves the single active reading typeface key, unifying settings.fontFamily
 * with accessibility.dyslexiaFont so UI highlight state and rendered typography
 * never disagree.
 */
export function resolveEffectiveReadingFontKey(params: {
  fontFamily?: 'serif' | 'sans';
  dyslexiaFont?: AccessibilitySettings['dyslexiaFont'] | null;
}): EffectiveReadingFontKey {
  const df = params.dyslexiaFont ?? 'default';
  if (df === 'lexend') return 'lexend';
  if (df === 'atkinson') return 'atkinson';
  if (df === 'opendyslexic-fallback') return 'opendyslexic-fallback';
  if (df === 'clean-sans') return 'sans';
  if (df === 'classic-serif') return 'serif';
  return params.fontFamily === 'sans' ? 'sans' : 'serif';
}

export function resolveReadingFontClass(params: {
  fontFamily?: 'serif' | 'sans';
  dyslexiaFont?: AccessibilitySettings['dyslexiaFont'] | null;
}): string {
  const key = resolveEffectiveReadingFontKey(params);
  switch (key) {
    case 'atkinson':
      return 'a11y-font-atkinson';
    case 'lexend':
      return 'a11y-font-lexend';
    case 'opendyslexic-fallback':
      return 'a11y-font-opendyslexic';
    case 'sans':
      return 'font-ui';
    case 'serif':
    default:
      return 'font-reading';
  }
}

export function computeReadingRulerTopPx(params: {
  elementTop: number;
  elementHeight: number;
  rulerHeightPx: number;
  minTopPx?: number;
  viewportHeight?: number;
}): number {
  const minTop = params.minTopPx ?? 48;
  const maxTop =
    typeof params.viewportHeight === 'number' && params.viewportHeight > minTop
      ? Math.max(minTop, params.viewportHeight - params.rulerHeightPx - 16)
      : Number.POSITIVE_INFINITY;
  const anchorOffset = Math.min(Math.max(0, params.elementHeight) / 2, 36);
  const raw = Math.round(params.elementTop + anchorOffset - params.rulerHeightPx / 2);
  return Math.min(maxTop, Math.max(minTop, raw));
}


