import test from 'node:test';
import assert from 'node:assert/strict';
import { tokenizeInteractiveParagraph } from './wordGlossary';

test('tokenizeInteractiveParagraph highlights multi-word glossary phrases intact and keeps words hoverable', () => {
  const segments = tokenizeInteractiveParagraph({
    text: 'Walking up the rear mountain path of Azure Cloud Sect, the ambient spirit energy grew calmer.',
    mode: 'translated',
    appliedTerms: [
      {
        entryId: 'g-1',
        sourceTerm: '青云宗',
        preferredTranslation: 'Azure Cloud Sect',
        category: 'location',
      },
    ],
  });

  const phrase = segments.find((s) => s.text === 'Azure Cloud Sect');
  assert.ok(phrase);
  assert.equal(phrase.kind, 'glossary-phrase');
  assert.equal(phrase.matchedSourceTerm, '青云宗');

  const word = segments.find((s) => s.text === 'spirit');
  assert.ok(word);
  assert.equal(word.kind, 'word');

  // Reconstructing segments reproduces the original string losslessly
  assert.equal(
    segments.map((s) => s.text).join(''),
    'Walking up the rear mountain path of Azure Cloud Sect, the ambient spirit energy grew calmer.'
  );
});

test('tokenizeInteractiveParagraph handles CJK original paragraphs cleanly', () => {
  const segments = tokenizeInteractiveParagraph({
    text: '「师兄，山门前的阵纹刚才微弱地闪了一下。」',
    mode: 'original',
    appliedTerms: [
      {
        entryId: 'g-4',
        sourceTerm: '师兄',
        preferredTranslation: 'Senior Brother',
        category: 'title',
      },
    ],
  });

  const phrase = segments.find((s) => s.text === '师兄');
  assert.ok(phrase);
  assert.equal(phrase.kind, 'glossary-phrase');
  assert.equal(
    segments.map((s) => s.text).join(''),
    '「师兄，山门前的阵纹刚才微弱地闪了一下。」'
  );
});
