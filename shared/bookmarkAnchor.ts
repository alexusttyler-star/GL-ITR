export interface ParagraphLayoutBox {
  paragraphIndex: number;
  topInViewport: number;
  height: number;
}

export interface CapturedReadingAnchor {
  paragraphIndex: number;
  paragraphOffsetRatio: number;
  scrollY: number;
  scrollRatio: number;
}

/**
 * Captures a reflow-invariant reading anchor from the currently visible paragraph boxes.
 * Uses a reading-eyeline anchor (28% down the viewport) so the position stays accurate
 * even if font size, column width, or theme changes later.
 */
export function captureReadingAnchor(params: {
  boxes: ParagraphLayoutBox[];
  viewportHeight: number;
  scrollY: number;
  scrollHeight: number;
}): CapturedReadingAnchor {
  const { boxes, viewportHeight, scrollY, scrollHeight } = params;
  const maxScroll = Math.max(1, scrollHeight - viewportHeight);
  const scrollRatio = Math.min(1, Math.max(0, scrollY / maxScroll));

  if (boxes.length === 0) {
    return {
      paragraphIndex: 0,
      paragraphOffsetRatio: 0,
      scrollY: Math.max(0, scrollY),
      scrollRatio,
    };
  }

  const eyeLineY = Math.max(80, Math.round(viewportHeight * 0.28));

  // Prefer the paragraph currently spanning the eye-line; otherwise pick the nearest visible one.
  let chosen = boxes[0];
  let bestDistance = Infinity;

  for (const box of boxes) {
    const bottom = box.topInViewport + box.height;
    if (box.topInViewport <= eyeLineY && bottom >= eyeLineY) {
      chosen = box;
      bestDistance = 0;
      break;
    }
    const dist =
      box.topInViewport > eyeLineY
        ? box.topInViewport - eyeLineY
        : eyeLineY - bottom;
    if (dist < bestDistance) {
      bestDistance = dist;
      chosen = box;
    }
  }

  const safeHeight = Math.max(1, chosen.height);
  const rawRatio = (eyeLineY - chosen.topInViewport) / safeHeight;
  const paragraphOffsetRatio = Math.min(1, Math.max(0, Number(rawRatio.toFixed(4))));

  return {
    paragraphIndex: chosen.paragraphIndex,
    paragraphOffsetRatio,
    scrollY: Math.max(0, Math.round(scrollY)),
    scrollRatio: Number(scrollRatio.toFixed(4)),
  };
}

/**
 * Computes the target document scrollY for restoring a bookmark after layout reflow
 * (e.g., font size, column width, or theme changes), placing the saved passage point
 * back at the reading eye-line.
 */
export function computeTargetScrollYForAnchor(params: {
  elementTopInDocument: number;
  elementHeight: number;
  paragraphOffsetRatio?: number;
  viewportHeight: number;
  fallbackScrollY?: number;
}): number {
  const {
    elementTopInDocument,
    elementHeight,
    paragraphOffsetRatio = 0,
    viewportHeight,
    fallbackScrollY = 0,
  } = params;

  if (elementHeight <= 0) {
    return Math.max(0, Math.round(fallbackScrollY));
  }

  const eyeLineY = Math.max(80, Math.round(viewportHeight * 0.28));
  const clampedRatio = Math.min(1, Math.max(0, paragraphOffsetRatio));
  const target = elementTopInDocument + clampedRatio * elementHeight - eyeLineY;
  return Math.max(0, Math.round(target));
}
