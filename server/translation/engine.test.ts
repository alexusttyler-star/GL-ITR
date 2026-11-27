import test from 'node:test';
import assert from 'node:assert/strict';
import type { GlossaryEntry } from '../../shared/types';
import { prepareTextWithGlossary, restoreGlossaryTokens } from './glossaryApplier';
import { TranslationEngine } from './engine';

const sampleGlossary: GlossaryEntry[] = [
  {
    id: 'g-1',
    bookId: 'book-1',
    sourceTerm: '青云宗',
    preferredTranslation: 'Azure Cloud Sect',
    category: 'location',
    notes: 'Main mountain sect',
    caseSensitive: false,
    isPublic: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'g-2',
    bookId: 'book-1',
    sourceTerm: '青云',
    preferredTranslation: 'Azure Cloud',
    category: 'terminology',
    notes: 'Shorter term',
    caseSensitive: false,
    isPublic: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
];

test('prepareTextWithGlossary prefers longest match before substring match', () => {
  const prepared = prepareTextWithGlossary('沿着青云宗的后山小径往上走。', sampleGlossary);
  assert.equal(prepared.appliedMatches.length, 1);
  assert.equal(prepared.appliedMatches[0].preferredTranslation, 'Azure Cloud Sect');
  const restored = restoreGlossaryTokens(prepared.tokenizedText, prepared.tokens);
  assert.equal(restored, '沿着Azure Cloud Sect的后山小径往上走。');
});

test('TranslationEngine translates paragraphs via mock provider and preserves glossary terms', async () => {
  const engine = new TranslationEngine();
  const res = await engine.translate({
    bookId: 'book-1',
    chapterId: 'ch-1',
    sourceLanguage: 'zh',
    targetLanguage: 'en',
    style: 'natural',
    paragraphs: [
      {
        id: 'p-1',
        index: 0,
        text: '沿着青云宗的后山小径往上走，空气里的灵气愈发沉静。',
        isDialogue: false,
      },
      {
        id: 'p-2',
        index: 1,
        text: '「不必惊慌，先用青云探查西侧石壁。」',
        isDialogue: true,
      },
    ],
    glossaryEntries: sampleGlossary,
  });

  assert.equal(res.isMock, true);
  assert.equal(res.items.length, 2);
  assert.match(res.items[0].translatedText, /Azure Cloud Sect/);
  assert.equal(
    res.items[0].translatedText,
    'Walking up the rear mountain path of Azure Cloud Sect, the ambient spirit energy grew noticeably calmer.'
  );
  assert.match(res.items[1].translatedText, /Azure Cloud/);
  assert.equal(res.items[1].translatedText.startsWith('"'), true);
  assert.equal(res.items[1].translatedText.endsWith('"'), true);
});

test('prepareTextWithGlossary numbers matched tokens sequentially regardless of preceding non-matching entries', () => {
  const manyEntries: GlossaryEntry[] = [
    { ...sampleGlossary[0], id: 'g-extra-1', sourceTerm: '九条律', preferredTranslation: 'Ritsu Kujo' },
    { ...sampleGlossary[0], id: 'g-extra-2', sourceTerm: '影渡り', preferredTranslation: 'Shadowstride' },
    ...sampleGlossary,
  ];
  const prepared = prepareTextWithGlossary('沿着青云宗的后山小径往上走，空气里的灵气愈发沉静。', manyEntries);
  assert.equal(
    prepared.tokenizedText,
    '沿着__GLOSSARY_TERM_0__的后山小径往上走，空气里的灵气愈发沉静。'
  );
});

test('TranslationEngine rejects unimplemented or unconfigured live model explicitly', async () => {
  const prevGemini = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  try {
    const engine = new TranslationEngine();
    await assert.rejects(
      () =>
        engine.translate(
          {
            bookId: 'book-1',
            chapterId: 'ch-1',
            sourceLanguage: 'zh',
            targetLanguage: 'en',
            style: 'natural',
            paragraphs: [],
            glossaryEntries: [],
          },
          'gpt-4o-mini',
          { fallbackToMockWhenUnconfigured: false }
        ),
      /adapter is not implemented/i
    );
    await assert.rejects(
      () =>
        engine.translate(
          {
            bookId: 'book-1',
            chapterId: 'ch-1',
            sourceLanguage: 'zh',
            targetLanguage: 'en',
            style: 'natural',
            paragraphs: [],
            glossaryEntries: [],
          },
          'gemini-4-hydrogen',
          { fallbackToMockWhenUnconfigured: false }
        ),
      /requires server environment variable/i
    );
  } finally {
    if (prevGemini === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevGemini;
  }
});

test('TranslationEngine applies target-word glossary overrides consistently in translated text', async () => {
  const engine = new TranslationEngine();
  const customGlossary: GlossaryEntry[] = [
    ...sampleGlossary,
    {
      id: 'g-target-1',
      bookId: 'book-1',
      sourceTerm: 'gleaming',
      preferredTranslation: 'shimmering',
      category: 'terminology',
      notes: 'User preferred alternative word choice',
      caseSensitive: false,
      isPublic: false,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
  ];
  const res = await engine.translate({
    bookId: 'book-1',
    chapterId: 'ch-1',
    sourceLanguage: 'zh',
    targetLanguage: 'en',
    style: 'natural',
    paragraphs: [
      {
        id: 'p-1',
        index: 0,
        text: '夜雨落在青瓦檐上，石阶被浸得发亮。',
        isDialogue: false,
      },
    ],
    glossaryEntries: customGlossary,
  });

  assert.match(res.items[0].translatedText, /shimmering/);
  assert.doesNotMatch(res.items[0].translatedText, /gleaming/);
});

test('TranslationEngine reports honest statuses without leaking secrets or falsely marking unimplemented adapters ready', async () => {
  const prevOpenAi = process.env.OPENAI_API_KEY;
  const prevAnthropic = process.env.ANTHROPIC_API_KEY;
  const prevGemini = process.env.GEMINI_API_KEY;

  try {
    delete process.env.OPENAI_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;
    delete process.env.GEMINI_API_KEY;

    const engine = new TranslationEngine();
    engine.clearVerificationCache();
    const unsetCatalog = engine.listProviders();
    const mockItem = unsetCatalog.find((p) => p.id === 'mock-translator');
    const openaiUnset = unsetCatalog.find((p) => p.id === 'gpt-4o-mini');
    const geminiUnset = unsetCatalog.find((p) => p.id === 'gemini-4-hydrogen');

    assert.equal(mockItem?.available, true);
    assert.equal(mockItem?.status, 'mock-active');
    assert.equal(openaiUnset?.available, false);
    assert.equal(openaiUnset?.status, 'adapter-not-implemented');
    assert.equal(geminiUnset?.available, false);
    assert.equal(geminiUnset?.status, 'secret-missing');

    // Setting OPENAI_API_KEY does NOT falsely mark unimplemented vendor adapter as live-ready
    process.env.OPENAI_API_KEY = 'sk-dummy-secret-value-never-expose';
    process.env.GEMINI_API_KEY = 'AIza-dummy-unverified-secret';
    const partialCatalog = engine.listProviders();
    const openaiWithKey = partialCatalog.find((p) => p.id === 'gpt-4o-mini');
    const geminiWithKey = partialCatalog.find((p) => p.id === 'gemini-4-hydrogen');

    assert.equal(openaiWithKey?.available, false);
    assert.equal(openaiWithKey?.serverKeyConfigured, true);
    assert.equal(openaiWithKey?.status, 'adapter-not-implemented');
    assert.equal(geminiWithKey?.available, true);
    assert.equal(geminiWithKey?.status, 'secret-unverified');
    assert.equal(JSON.stringify(partialCatalog).includes('sk-dummy-secret-value-never-expose'), false);
    assert.equal(JSON.stringify(partialCatalog).includes('AIza-dummy-unverified-secret'), false);

    // Probing unimplemented adapter explicitly returns ok: false and adapter-not-implemented
    const openaiProbe = await engine.testConnection('gpt-4o-mini');
    assert.equal(openaiProbe.ok, false);
    assert.equal(openaiProbe.status, 'adapter-not-implemented');
  } finally {
    if (prevOpenAi === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = prevOpenAi;
    if (prevAnthropic === undefined) delete process.env.ANTHROPIC_API_KEY;
    else process.env.ANTHROPIC_API_KEY = prevAnthropic;
    if (prevGemini === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevGemini;
  }
});

test('TranslationEngine exposes expanded multi-vendor catalog with honest live vs unimplemented flags', () => {
  const prevGemini = process.env.GEMINI_API_KEY;
  const prevDeepL = process.env.DEEPL_API_KEY;
  const prevMistral = process.env.MISTRAL_API_KEY;

  try {
    process.env.GEMINI_API_KEY = 'AIza-dummy-gemini-key';
    process.env.DEEPL_API_KEY = 'deepl-dummy-key';
    delete process.env.MISTRAL_API_KEY;

    const engine = new TranslationEngine();
    const catalog = engine.listProviders();
    const ids = catalog.map((p) => p.id);

    for (const expectedId of [
      'mock-translator',
      'gemini-4-hydrogen',
      'gemini-3.1-flash-lite',
      'gpt-4o-mini',
      'gpt-4.1',
      'claude-3.5-sonnet',
      'claude-3.7-sonnet',
      'deepl-pro',
      'mistral-large',
      'command-a',
      'qwen-plus',
      'custom-endpoint',
    ]) {
      assert.equal(ids.includes(expectedId), true, `Missing engine ${expectedId}`);
    }

    assert.equal(catalog.find((p) => p.id === 'gemini-3.1-flash-lite')?.available, true);
    assert.equal(catalog.find((p) => p.id === 'gemini-3.1-flash-lite')?.status, 'secret-unverified');
    assert.equal(catalog.find((p) => p.id === 'deepl-pro')?.available, false);
    assert.equal(catalog.find((p) => p.id === 'deepl-pro')?.status, 'adapter-not-implemented');
    assert.equal(catalog.find((p) => p.id === 'mistral-large')?.available, false);
  } finally {
    if (prevGemini === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevGemini;
    if (prevDeepL === undefined) delete process.env.DEEPL_API_KEY;
    else process.env.DEEPL_API_KEY = prevDeepL;
    if (prevMistral === undefined) delete process.env.MISTRAL_API_KEY;
    else process.env.MISTRAL_API_KEY = prevMistral;
  }
});

test('TranslationEngine translates cleanly into newly added global languages', async () => {
  const engine = new TranslationEngine();
  for (const lang of ['vi', 'fa', 'ar', 'yo', 'pl', 'am'] as const) {
    const res = await engine.translate({
      bookId: 'book-1',
      chapterId: 'ch-1',
      sourceLanguage: 'en',
      targetLanguage: lang,
      style: 'natural',
      paragraphs: [{ id: 'p-1', index: 0, text: 'The wind rose above the sanctuary.', isDialogue: false }],
      glossaryEntries: [],
    });
    assert.equal(res.targetLanguage, lang);
    assert.equal(res.items.length, 1);
    assert.ok(res.items[0].translatedText.length > 0);
  }
});

