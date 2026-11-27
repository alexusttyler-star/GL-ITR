import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyAccessibilityPreset,
  buildHapticPulsePattern,
  clampMagnifierScale,
  computeReadingRulerTopPx,
  DEFAULT_ACCESSIBILITY_SETTINGS,
  detectEyeTrackingPlatform,
  getHtmlAccessibilityAttributes,
  mergeAccessibilitySettings,
  parseVoiceCommandTranscript,
  resolveEffectiveEyeInputMode,
  resolveEffectiveReadingFontKey,
  resolveEyeTrackingScrollCommand,
  resolveNarrationTouchZoneAction,
  resolveParagraphStepIndex,
  resolveReadingFontClass,
  resolveSensitivityThresholds,
  resolveSpeechBcp47Lang,
  selectBestSpeechVoice,
  shouldTriggerScrollHaptic,
  splitSpeechChunks,
} from './accessibility';

test('Accessibility presets configure deterministic visual, typography, and distraction-reduction defaults', () => {
  const dyslexia = applyAccessibilityPreset(DEFAULT_ACCESSIBILITY_SETTINGS, 'dyslexia-friendly');
  assert.equal(dyslexia.dyslexiaFont, 'atkinson');
  assert.equal(dyslexia.forceLeftAlign, true);
  assert.equal(dyslexia.pageTint, 'cream');
  assert.ok(dyslexia.letterSpacingEm > 0);
  assert.ok(dyslexia.wordSpacingEm > 0);

  const largePrint = applyAccessibilityPreset(DEFAULT_ACCESSIBILITY_SETTINGS, 'large-print');
  assert.equal(largePrint.uiScale, 1.25);
  assert.equal(largePrint.largeTouchTargets, true);
  assert.equal(largePrint.contrastMode, 'high-contrast-light');

  const attrs = getHtmlAccessibilityAttributes(largePrint);
  assert.equal(attrs['data-a11y-contrast'], 'high-contrast-light');
  assert.equal(attrs['--a11y-ui-scale'], '1.25');

  const lexendMerged = mergeAccessibilitySettings({ dyslexiaFont: 'lexend' });
  assert.equal(lexendMerged.dyslexiaFont, 'lexend');
});

test('Narration touch zones, haptic cadences, and local browser voice command parser behave accurately', () => {
  const zones = {
    enabled: true,
    left: 'rewind' as const,
    center: 'pause-resume' as const,
    right: 'fast-forward' as const,
    bottom: 'stop' as const,
  };
  assert.equal(
    resolveNarrationTouchZoneAction({ xRatio: 0.15, yRatio: 0.4, config: zones }),
    'rewind'
  );
  assert.equal(
    resolveNarrationTouchZoneAction({ xRatio: 0.5, yRatio: 0.4, config: zones }),
    'pause-resume'
  );
  assert.equal(
    resolveNarrationTouchZoneAction({ xRatio: 0.85, yRatio: 0.4, config: zones }),
    'fast-forward'
  );
  assert.equal(
    resolveNarrationTouchZoneAction({ xRatio: 0.5, yRatio: 0.85, config: zones }),
    'stop'
  );

  const morse = buildHapticPulsePattern('morse-rhythm', 'chapter-boundary');
  const braille = buildHapticPulsePattern('braille-pulse', 'page-turn');
  const scrollPulse = buildHapticPulsePattern('subtle', 'scroll-step');
  const highlightPulse = buildHapticPulsePattern('braille-pulse', 'highlight');
  assert.ok(morse.length >= 3 && morse.every((ms) => ms > 0));
  assert.ok(braille.length >= 3);
  assert.ok(scrollPulse.length >= 1 && scrollPulse.every((ms) => ms > 0));
  assert.ok(highlightPulse.length >= 3 && highlightPulse.every((ms) => ms > 0));

  assert.equal(
    shouldTriggerScrollHaptic({
      scrollY: 300,
      lastPulseScrollY: 0,
      nowMs: 1000,
      lastPulseAtMs: 500,
    }),
    true
  );
  assert.equal(
    shouldTriggerScrollHaptic({
      scrollY: 80,
      lastPulseScrollY: 0,
      nowMs: 1000,
      lastPulseAtMs: 500,
    }),
    false
  );
  assert.equal(
    shouldTriggerScrollHaptic({
      scrollY: 500,
      lastPulseScrollY: 0,
      nowMs: 600,
      lastPulseAtMs: 500,
    }),
    false
  );

  const merged = mergeAccessibilitySettings({ hapticTriggers: { scroll: true, pageSwipe: false, highlight: true } });
  assert.deepEqual(merged.hapticTriggers, { scroll: true, pageSwipe: false, highlight: true });

  assert.deepEqual(parseVoiceCommandTranscript('please turn page next'), { type: 'next-page' });
  assert.deepEqual(parseVoiceCommandTranscript('Read aloud now'), { type: 'start-tts' });
  assert.deepEqual(parseVoiceCommandTranscript('Open community'), {
    type: 'navigate',
    route: 'community',
  });
});

test('Interaction sensitivity thresholds, eye-tracking scroll bands, and TTS defaults resolve cleanly', () => {
  assert.equal(DEFAULT_ACCESSIBILITY_SETTINGS.ttsVolume, 1);
  assert.equal(DEFAULT_ACCESSIBILITY_SETTINGS.ttsCaptionsEnabled, true);
  assert.ok(Object.keys(DEFAULT_ACCESSIBILITY_SETTINGS).length <= 40);

  const balanced = resolveSensitivityThresholds(DEFAULT_ACCESSIBILITY_SETTINGS);
  assert.equal(balanced.holdMs, 340);
  assert.equal(balanced.tapMoveTolerancePx, 12);
  assert.equal(balanced.swipeThresholdPx, 42);

  const responsive = resolveSensitivityThresholds({
    highlightHoldSensitivity: 'quick',
    glossaryTapSensitivity: 'sensitive',
    readerPopupSensitivity: 'sensitive',
  });
  assert.ok(responsive.holdMs < balanced.holdMs);
  assert.ok(responsive.tapMoveTolerancePx > balanced.tapMoveTolerancePx);
  assert.ok(responsive.swipeThresholdPx < balanced.swipeThresholdPx);

  const strict = resolveSensitivityThresholds({
    highlightHoldSensitivity: 'deliberate',
    glossaryTapSensitivity: 'deliberate',
    readerPopupSensitivity: 'deliberate',
  });
  assert.ok(strict.holdMs > balanced.holdMs);
  assert.ok(strict.tapMoveTolerancePx < balanced.tapMoveTolerancePx);
  assert.ok(strict.swipeThresholdPx > balanced.swipeThresholdPx);

  const baseEye = { ...DEFAULT_ACCESSIBILITY_SETTINGS.eyeTrackingScroll, enabled: true };
  const upCmd = resolveEyeTrackingScrollCommand({ yRatio: 0.08, config: baseEye });
  assert.equal(upCmd.direction, -1);
  assert.equal(upCmd.zoneLabel, 'up-zone');
  assert.ok(upCmd.speedPxPerSec > 0);

  const neutralCmd = resolveEyeTrackingScrollCommand({ yRatio: 0.48, config: baseEye });
  assert.equal(neutralCmd.direction, 0);
  assert.equal(neutralCmd.zoneLabel, 'neutral');

  const downCmd = resolveEyeTrackingScrollCommand({ yRatio: 0.9, config: baseEye });
  assert.equal(downCmd.direction, 1);
  assert.equal(downCmd.zoneLabel, 'down-zone');
  assert.ok(downCmd.speedPxPerSec > 0);

  const downOnlyUpLook = resolveEyeTrackingScrollCommand({
    yRatio: 0.05,
    config: { ...baseEye, directionMode: 'down-only' },
  });
  assert.equal(downOnlyUpLook.direction, 0);

  const responsiveDown = resolveEyeTrackingScrollCommand({
    yRatio: 0.85,
    config: { ...baseEye, sensitivity: 'responsive' },
  });
  const gentleDown = resolveEyeTrackingScrollCommand({
    yRatio: 0.85,
    config: { ...baseEye, sensitivity: 'gentle' },
  });
  assert.ok(responsiveDown.speedPxPerSec > gentleDown.speedPxPerSec);
});

test('Eye-tracker detects Android vs iPhone vs Desktop and narrator helpers split & select voices cleanly', () => {
  const androidInfo = detectEyeTrackingPlatform(
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/126.0.0.0 Mobile Safari/537.36',
    5
  );
  assert.equal(androidInfo.platform, 'android');
  assert.equal(androidInfo.supportsAppleEyeCursor, false);
  assert.equal(androidInfo.recommendedInputMode, 'camera-gaze');
  assert.equal(resolveEffectiveEyeInputMode('pointer-dwell', androidInfo), 'camera-gaze');

  const iphoneInfo = detectEyeTrackingPlatform(
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',
    5
  );
  assert.equal(iphoneInfo.platform, 'ios');
  assert.equal(iphoneInfo.supportsAppleEyeCursor, true);
  assert.equal(resolveEffectiveEyeInputMode('pointer-dwell', iphoneInfo), 'pointer-dwell');

  const desktopInfo = detectEyeTrackingPlatform(
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36',
    0
  );
  assert.equal(desktopInfo.platform, 'desktop');
  assert.equal(desktopInfo.supportsAppleEyeCursor, false);
  assert.equal(resolveEffectiveEyeInputMode('camera-gaze', desktopInfo), 'camera-gaze');
  assert.equal(resolveEffectiveEyeInputMode('pointer-dwell', desktopInfo), 'pointer-dwell');

  assert.equal(resolveSpeechBcp47Lang('zh'), 'zh-CN');
  assert.equal(resolveSpeechBcp47Lang('ja'), 'ja-JP');
  assert.equal(resolveSpeechBcp47Lang('en'), 'en-US');

  const longPara =
    'Rain fell steadily across the stone courtyard while the archivist arranged the lanterns. ' +
    'Another gust rattled the wooden shutters along the western hall and scattered dry pine needles. ' +
    'By midnight the mountain path was silent again.';
  const chunks = splitSpeechChunks(longPara, 100);
  assert.ok(chunks.length >= 2);
  assert.ok(chunks.every((c) => c.length <= 100));

  const voices = [
    { name: 'English US', lang: 'en-US', default: true },
    { name: 'Chinese Tingting', lang: 'zh-CN', default: false },
  ];
  assert.equal(selectBestSpeechVoice(voices, '', 'zh-CN')?.name, 'Chinese Tingting');
  assert.equal(selectBestSpeechVoice(voices, 'English US', 'zh-CN')?.name, 'English US');
});

test('Magnifier clamping, reduced transparency attributes, haptic speed scaling, and screen-reader paragraph stepping work deterministically', () => {
  assert.equal(clampMagnifierScale(undefined), 1.35);
  assert.equal(clampMagnifierScale(0.5), 1.15);
  assert.equal(clampMagnifierScale(3.5), 2.0);
  assert.equal(clampMagnifierScale(1.65), 1.65);

  const reduced = mergeAccessibilitySettings({ reducedTransparency: true });
  assert.equal(getHtmlAccessibilityAttributes(reduced)['data-a11y-reduced-transparency'], 'true');

  const normalPulse = buildHapticPulsePattern('morse-rhythm', 'page-turn', 'normal');
  const relaxedPulse = buildHapticPulsePattern('morse-rhythm', 'page-turn', 'relaxed');
  const crispPulse = buildHapticPulsePattern('morse-rhythm', 'page-turn', 'crisp');
  assert.ok(relaxedPulse[0] > normalPulse[0]);
  assert.ok(crispPulse[0] < normalPulse[0]);
  assert.ok(crispPulse.every((ms) => ms >= 8));

  assert.equal(resolveParagraphStepIndex({ currentIndex: 0, delta: -1, totalParagraphs: 5 }), 0);
  assert.equal(resolveParagraphStepIndex({ currentIndex: 0, delta: 1, totalParagraphs: 5 }), 1);
  assert.equal(resolveParagraphStepIndex({ currentIndex: 4, delta: 1, totalParagraphs: 5 }), 4);
  assert.equal(resolveParagraphStepIndex({ currentIndex: 2, delta: -1, totalParagraphs: 0 }), 0);
});

test('Unified typeface resolution and focus ruler position calculations work deterministically', () => {
  assert.equal(
    resolveEffectiveReadingFontKey({ fontFamily: 'sans', dyslexiaFont: 'default' }),
    'sans'
  );
  assert.equal(
    resolveEffectiveReadingFontKey({ fontFamily: 'serif', dyslexiaFont: 'lexend' }),
    'lexend'
  );
  assert.equal(
    resolveEffectiveReadingFontKey({ fontFamily: 'serif', dyslexiaFont: 'clean-sans' }),
    'sans'
  );
  assert.equal(
    resolveReadingFontClass({ fontFamily: 'sans', dyslexiaFont: 'classic-serif' }),
    'font-reading'
  );
  assert.equal(
    resolveReadingFontClass({ fontFamily: 'serif', dyslexiaFont: 'atkinson' }),
    'a11y-font-atkinson'
  );

  assert.equal(
    computeReadingRulerTopPx({
      elementTop: 20,
      elementHeight: 120,
      rulerHeightPx: 72,
      minTopPx: 48,
      viewportHeight: 800,
    }),
    48
  );
  assert.equal(
    computeReadingRulerTopPx({
      elementTop: 300,
      elementHeight: 100,
      rulerHeightPx: 72,
      minTopPx: 48,
      viewportHeight: 800,
    }),
    300
  );
});

