import test from 'node:test';
import assert from 'node:assert/strict';
import {
  expandHighlightRange,
  extractHighlightedPhrase,
  isSegmentHighlighted,
  normalizeHighlightRange,
  trimHighlightRange,
  type PhraseHighlightSelection,
} from './phraseHighlight';
import { tokenizeInteractiveParagraph } from './wordGlossary';

test('normalizeHighlightRange handles reverse drag selection order', () => {
  assert.deepEqual(normalizeHighlightRange(6, 2), { start: 2, end: 6 });
  assert.equal(isSegmentHighlighted(4, 6, 2), true);
  assert.equal(isSegmentHighlighted(1, 6, 2), false);
});

test('extractHighlightedPhrase and expandHighlightRange select multi-word English phrases cleanly', () => {
  const segments = tokenizeInteractiveParagraph({
    text: 'Night rain fell against the blue-tiled eaves.',
    mode: 'translated',
    glossaryEntries: [],
  });

  // Find index of "blue" (or "blue-tiled") and "eaves"
  const blueIdx = segments.findIndex((s) => s.text.toLowerCase().includes('blue'));
  assert.ok(blueIdx >= 0);

  let selection: PhraseHighlightSelection = {
    paragraphId: 'p1',
    mode: 'translated',
    startSegmentIndex: blueIdx,
    endSegmentIndex: blueIdx,
    originalParagraphText: '夜雨落在青瓦檐上。',
  };

  selection = expandHighlightRange(selection, 'right', segments);
  // Expand once more if hyphenated token was split
  const phrase1 = extractHighlightedPhrase(segments, selection.startSegmentIndex, selection.endSegmentIndex);
  assert.ok(phrase1.length > 'blue'.length);

  selection = expandHighlightRange(selection, 'right', segments);
  selection = expandHighlightRange(selection, 'right', segments);
  const fullPhrase = extractHighlightedPhrase(
    segments,
    selection.startSegmentIndex,
    selection.endSegmentIndex
  );
  assert.ok(fullPhrase.includes('eaves'));

  const trimmed = trimHighlightRange(selection, 'right', segments);
  const trimmedPhrase = extractHighlightedPhrase(
    segments,
    trimmed.startSegmentIndex,
    trimmed.endSegmentIndex
  );
  assert.equal(trimmedPhrase.includes('eaves'), false);
});

test('extractHighlightedPhrase handles CJK tokens without extra spaces', () => {
  const segments = tokenizeInteractiveParagraph({
    text: '青云宗的后山小径',
    mode: 'original',
    glossaryEntries: [],
  });
  const combined = extractHighlightedPhrase(segments, 0, segments.length - 1);
  assert.equal(combined, '青云宗的后山小径');
});
