import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateBookPercentComplete,
  countWordsOrUnits,
  detectDialogueParagraph,
  parseAuthorizedTextIntoChapters,
  splitParagraphs,
} from './textParser';

test('detectDialogueParagraph identifies English and CJK dialogue lines', () => {
  assert.equal(detectDialogueParagraph('"Do not step past the boundary stone."'), true);
  assert.equal(detectDialogueParagraph('「师兄，灵脉的波动变了。」'), true);
  assert.equal(detectDialogueParagraph('The rain fell steadily across the courtyard.'), false);
});

test('countWordsOrUnits counts Latin words and CJK characters accurately', () => {
  assert.equal(countWordsOrUnits('The lantern flickered twice.'), 4);
  assert.equal(countWordsOrUnits('青云宗外门'), 5);
});

test('splitParagraphs preserves paragraph boundaries and dialogue flags', () => {
  const paragraphs = splitParagraphs(
    'The valley mist parted at dawn.\n\n"Did you hear the bell?" asked Lin.\n\nHe waited beside the stone arch.',
    'ch-1'
  );
  assert.equal(paragraphs.length, 3);
  assert.equal(paragraphs[0].isDialogue, false);
  assert.equal(paragraphs[1].isDialogue, true);
  assert.equal(paragraphs[2].index, 2);
});

test('parseAuthorizedTextIntoChapters splits multi-chapter text cleanly', () => {
  const sample = [
    'Chapter 1: The Lantern Gate',
    'The old watchtower stood above the river.',
    '',
    '"Keep your cloak dry," said Master Shen.',
    '',
    'Chapter 2: Ash and Ink',
    'By noon the ferry had crossed to the eastern pier.',
  ].join('\n');

  const chapters = parseAuthorizedTextIntoChapters('book-1', sample);
  assert.equal(chapters.length, 2);
  assert.equal(chapters[0].title, 'Chapter 1: The Lantern Gate');
  assert.equal(chapters[0].paragraphs.length, 2);
  assert.equal(chapters[1].chapterNumber, 2);
  assert.equal(chapters[1].paragraphs.length, 1);
});

test('calculateBookPercentComplete computes progress across chapters', () => {
  const chapters = [
    {
      id: 'c1',
      paragraphs: [
        { id: 'p1', index: 0, text: 'A', isDialogue: false },
        { id: 'p2', index: 1, text: 'B', isDialogue: false },
      ],
    },
    {
      id: 'c2',
      paragraphs: [
        { id: 'p3', index: 0, text: 'C', isDialogue: false },
        { id: 'p4', index: 1, text: 'D', isDialogue: false },
      ],
    },
  ];
  assert.equal(calculateBookPercentComplete(chapters, 'c1', 0), 25);
  assert.equal(calculateBookPercentComplete(chapters, 'c1', 1), 50);
  assert.equal(calculateBookPercentComplete(chapters, 'c2', 1), 100);
});
