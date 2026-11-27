import test from 'node:test';
import assert from 'node:assert/strict';
import {
  captureReadingAnchor,
  computeTargetScrollYForAnchor,
} from './bookmarkAnchor';

test('captureReadingAnchor captures paragraph index and within-paragraph ratio at viewport eye-line', () => {
  const anchor = captureReadingAnchor({
    boxes: [
      { paragraphIndex: 0, topInViewport: -120, height: 180 },
      { paragraphIndex: 1, topInViewport: 100, height: 240 },
      { paragraphIndex: 2, topInViewport: 380, height: 200 },
    ],
    viewportHeight: 900,
    scrollY: 420,
    scrollHeight: 2400,
  });

  // eyeLineY = 900 * 0.28 = 252; paragraph 1 spans 100..340
  // ratio = (252 - 100) / 240 = 152 / 240 = 0.6333
  assert.equal(anchor.paragraphIndex, 1);
  assert.ok(Math.abs(anchor.paragraphOffsetRatio - 0.6333) < 0.001);
  assert.equal(anchor.scrollY, 420);
});

test('computeTargetScrollYForAnchor remains accurate after font-size / column-width reflow', () => {
  // After increasing font size and narrowing column, paragraph 1 is taller and pushed lower
  const targetScrollY = computeTargetScrollYForAnchor({
    elementTopInDocument: 980,
    elementHeight: 420,
    paragraphOffsetRatio: 0.5,
    viewportHeight: 900,
  });

  // eyeLineY = 252; 980 + 0.5 * 420 - 252 = 980 + 210 - 252 = 938
  assert.equal(targetScrollY, 938);
});
