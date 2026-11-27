import type { TextSegment } from './wordGlossary';

export interface PhraseHighlightSelection {
  paragraphId: string;
  mode: 'original' | 'translated';
  startSegmentIndex: number;
  endSegmentIndex: number;
  originalParagraphText: string;
}

export function normalizeHighlightRange(
  startSegmentIndex: number,
  endSegmentIndex: number
): { start: number; end: number } {
  const start = Math.max(0, Math.min(startSegmentIndex, endSegmentIndex));
  const end = Math.max(0, Math.max(startSegmentIndex, endSegmentIndex));
  return { start, end };
}

export function isSegmentHighlighted(
  segmentIndex: number,
  startSegmentIndex: number,
  endSegmentIndex: number
): boolean {
  const { start, end } = normalizeHighlightRange(startSegmentIndex, endSegmentIndex);
  return segmentIndex >= start && segmentIndex <= end;
}

export function extractHighlightedPhrase(
  segments: TextSegment[],
  startSegmentIndex: number,
  endSegmentIndex: number
): string {
  if (segments.length === 0) return '';
  const { start, end } = normalizeHighlightRange(startSegmentIndex, endSegmentIndex);
  const clampedStart = Math.min(start, segments.length - 1);
  const clampedEnd = Math.min(end, segments.length - 1);
  return segments
    .slice(clampedStart, clampedEnd + 1)
    .map((s) => s.text)
    .join('')
    .trim();
}

export function expandHighlightRange(
  selection: PhraseHighlightSelection,
  direction: 'left' | 'right',
  segments: TextSegment[]
): PhraseHighlightSelection {
  if (segments.length === 0) return selection;
  const { start, end } = normalizeHighlightRange(
    selection.startSegmentIndex,
    selection.endSegmentIndex
  );

  if (direction === 'left') {
    let idx = start - 1;
    while (idx >= 0 && segments[idx].kind === 'punctuation') {
      idx -= 1;
    }
    if (idx < 0) return { ...selection, startSegmentIndex: start, endSegmentIndex: end };
    return {
      ...selection,
      startSegmentIndex: idx,
      endSegmentIndex: end,
    };
  }

  let idx = end + 1;
  while (idx < segments.length && segments[idx].kind === 'punctuation') {
    idx += 1;
  }
  if (idx >= segments.length) {
    return { ...selection, startSegmentIndex: start, endSegmentIndex: end };
  }
  return {
    ...selection,
    startSegmentIndex: start,
    endSegmentIndex: idx,
  };
}

export function trimHighlightRange(
  selection: PhraseHighlightSelection,
  side: 'left' | 'right',
  segments: TextSegment[]
): PhraseHighlightSelection {
  if (segments.length === 0) return selection;
  const { start, end } = normalizeHighlightRange(
    selection.startSegmentIndex,
    selection.endSegmentIndex
  );
  if (start === end) {
    return { ...selection, startSegmentIndex: start, endSegmentIndex: end };
  }

  if (side === 'left') {
    let idx = start + 1;
    while (idx <= end && segments[idx].kind === 'punctuation') {
      idx += 1;
    }
    if (idx > end) return { ...selection, startSegmentIndex: end, endSegmentIndex: end };
    return { ...selection, startSegmentIndex: idx, endSegmentIndex: end };
  }

  let idx = end - 1;
  while (idx >= start && segments[idx].kind === 'punctuation') {
    idx -= 1;
  }
  if (idx < start) return { ...selection, startSegmentIndex: start, endSegmentIndex: start };
  return { ...selection, startSegmentIndex: start, endSegmentIndex: idx };
}
