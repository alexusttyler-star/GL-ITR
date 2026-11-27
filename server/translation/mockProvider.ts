import {
  LANGUAGE_LABELS,
  type LanguageCode,
  type ProviderDescriptor,
  type TranslationStyle,
} from '../../shared/types';
import {
  applyTargetTextGlossaryOverrides,
  prepareTextWithGlossary,
  restoreGlossaryTokens,
} from './glossaryApplier';
import type {
  TranslationProvider,
  TranslationRequest,
  TranslationResponse,
  TranslationResultItem,
} from './types';

/**
 * Curated deterministic mock phrase dictionary for the included authorized samples
 * so paragraph-by-paragraph reading and glossary substitution read coherently
 * across languages and styles while remaining explicitly a mock provider.
 */
const KNOWN_SEGMENT_TRANSLATIONS: Record<string, Partial<Record<LanguageCode, string>>> = {
  '夜雨落在青瓦檐上，石阶被浸得发亮。': {
    en: 'Night rain fell against the blue-tiled eaves, leaving the stone steps gleaming with moisture.',
    es: 'La lluvia nocturna caía sobre los aleros de teja azul, dejando los escalones de piedra relucientes.',
    fr: 'La pluie nocturne tombait sur les avant-toits de tuiles bleues, faisant luire les marches de pierre.',
    de: 'Nachtregen fiel auf die blauen Ziegeltraufen und ließ die Steinstufen feucht glänzen.',
    ja: '夜雨が青い瓦の軒に降り注ぎ、石段は濡れて静かに光っていた。',
    ko: '밤비가 푸른 기와 처마에 떨어지며 돌계단을 젖어 빛나게 했다.',
  },
  '沿着__GLOSSARY_TERM_0__的后山小径往上走，空气里的灵气愈发沉静。': {
    en: 'Walking up the rear mountain path of __GLOSSARY_TERM_0__, the ambient spirit energy grew noticeably calmer.',
    es: 'Al subir por el sendero trasero de __GLOSSARY_TERM_0__, la energía espiritual del aire se volvía más serena.',
  },
  '「__GLOSSARY_TERM_0__，山门前的阵纹刚才微弱地闪了一下。」': {
    en: '"__GLOSSARY_TERM_0__, the formation lines before the mountain gate flickered faintly just a moment ago."',
    es: '"__GLOSSARY_TERM_0__, las líneas de formación ante la puerta de la montaña parpadearon levemente hace un instante."',
  },
  '「不必惊慌，先用__GLOSSARY_TERM_0__探查西侧石壁。」': {
    en: '"There is no need to panic. Inspect the western stone wall first using __GLOSSARY_TERM_0__."',
    es: '"No hace falta entrar en pánico. Examina primero el muro occidental con __GLOSSARY_TERM_0__."',
  },
  '石灯笼在风里摇晃，映出__GLOSSARY_TERM_0__腰间那枚旧玉简的纹路。': {
    en: 'The stone lantern swayed in the wind, illuminating the carved lines of the old jade slip at __GLOSSARY_TERM_0__\'s waist.',
  },
  '窗外的雪停了，书房里只剩炭火轻响。': {
    en: 'The snow outside the window had stopped, leaving only the quiet crackle of charcoal inside the study.',
  },
  '「今夜的茶，比往常更苦一些。」': {
    en: '"Tonight\'s tea carries a deeper bitterness than usual."',
  },
  '__GLOSSARY_TERM_0__合上手中的竹简，望向__GLOSSARY_TERM_1__远处的灯火，默默思索西侧石壁上留下的残印。': {
    en: '__GLOSSARY_TERM_0__ closed the bamboo slips in hand and gazed toward the distant lanterns of __GLOSSARY_TERM_1__, quietly pondering the faint imprint left on the western stone wall.',
  },
  '__GLOSSARY_TERM_1__合上手中的竹简，望向__GLOSSARY_TERM_0__远处的灯火，默默思索西侧石壁上留下的残印。': {
    en: '__GLOSSARY_TERM_1__ closed the bamboo slips in hand and gazed toward the distant lanterns of __GLOSSARY_TERM_0__, quietly pondering the faint imprint left on the western stone wall.',
  },
  '冬の朝、古い時計台の鐘が霧の向こうで一度だけ鳴った。': {
    en: 'On a winter morning, the bell of the old clock tower rang out once beyond the mist.',
    es: 'En una mañana de invierno, la campana de la antigua torre del reloj sonó una sola vez más allá de la niebla.',
  },
  '「__GLOSSARY_TERM_0__の記録帳は、まだ書庫の三段目にあるはずだ。」': {
    en: '"The ledger of __GLOSSARY_TERM_0__ should still rest on the third shelf of the archive."',
  },
  '石畳を踏みしめるたびに、遠くから__GLOSSARY_TERM_0__の気配が近づいてくる。': {
    en: 'With every step across the flagstones, the presence of __GLOSSARY_TERM_0__ drew nearer from afar.',
  },
  '「急ぐな。灯りが消える前に、頁の余白を写し取るんだ。」': {
    en: '"Do not rush. Copy the margin notes from the page before the lamp burns low."',
  },
  '清晨的雾气漫过松林，__GLOSSARY_TERM_0__北峰的石碑在朝阳下泛出微光。': {
    en: 'Morning mist drifted across the pine forest as the stone stele on the northern peak of __GLOSSARY_TERM_0__ caught a faint morning glow.',
  },
  '「__GLOSSARY_TERM_0__，这柄木剑上的刻痕，像是失传已久的__GLOSSARY_TERM_1__起手式。」': {
    en: '"__GLOSSARY_TERM_0__, the notches carved into this wooden sword resemble the opening stance of the long-lost __GLOSSARY_TERM_1__."',
  },
  '少年轻轻拂去青苔，听见山风穿过剑阁檐角的清越回响。': {
    en: 'The youth gently brushed away the moss and heard the mountain breeze resonate cleanly along the eaves of the sword pavilion.',
  },
  '골목 끝 작은 찻집 창가에 올해 첫눈이 조용히 내려앉았다.': {
    en: 'The first snow of the year settled quietly along the window ledge of the small teahouse at the end of the alley.',
  },
  '“오늘도 따뜻한 유자차 한 잔으로 시작해 볼까요?”': {
    en: '"Shall we begin today as well with a warm cup of citron tea?"',
  },
  '나무 탁자 위에는 오래된 만년필로 적은 짧은 편지가 놓여 있었다.': {
    en: 'On the wooden table rested a brief letter written with an old fountain pen.',
  },
  'Antes del amanecer, la cúpula de vidrio reflejaba estrellas que ningún mapa había nombrado.': {
    en: 'Before dawn, the glass dome reflected constellations that no chart had ever named.',
  },
  '«Anota la inclinación del espejo antes de que cambie el viento del desierto.»': {
    en: '"Record the inclination of the mirror before the desert wind shifts."',
  },
  'En la mesa de roble, los cuadernos de latón guardaban décadas de observaciones pacientes.': {
    en: 'Upon the oak table, brass-bound notebooks preserved decades of patient observations.',
  },
};

function preserveDialogueShell(text: string): {
  prefix: string;
  core: string;
  suffix: string;
  isDialogue: boolean;
} {
  const trimmed = text.trim();
  const pairs: Array<[string, string]> = [
    ['「', '」'],
    ['『', '』'],
    ['“', '”'],
    ['"', '"'],
    ['«', '»'],
  ];

  for (const [open, close] of pairs) {
    if (trimmed.startsWith(open) && trimmed.endsWith(close) && trimmed.length > 2) {
      return {
        prefix: '"',
        core: trimmed.slice(open.length, trimmed.length - close.length).trim(),
        suffix: '"',
        isDialogue: true,
      };
    }
  }

  if (trimmed.startsWith('—')) {
    return {
      prefix: '— ',
      core: trimmed.slice(1).trim(),
      suffix: '',
      isDialogue: true,
    };
  }

  return {
    prefix: '',
    core: trimmed,
    suffix: '',
    isDialogue: false,
  };
}

function applyStyleTone(
  sentence: string,
  style: TranslationStyle,
  isDialogue: boolean
): string {
  switch (style) {
    case 'literary':
      return isDialogue
        ? sentence
        : sentence.replace(/\.$/, ', lingering quietly in the hush.');
    case 'literal':
      return `[Literal rendering] ${sentence}`;
    case 'concise': {
      const words = sentence.split(/\s+/);
      if (words.length > 14) {
        return `${words.slice(0, 12).join(' ')}...`;
      }
      return sentence;
    }
    case 'natural':
    default:
      return sentence;
  }
}

function translateWithGlossariesAndDictionary(
  tokenizedText: string,
  tokens: Array<{ token: string; entry: { preferredTranslation: string } }>,
  sourceLanguage: LanguageCode,
  targetLanguage: LanguageCode,
  style: TranslationStyle
): string {
  // Check exact known segment match first (with glossary tokens intact)
  const exact = KNOWN_SEGMENT_TRANSLATIONS[tokenizedText.trim()]?.[targetLanguage];
  if (exact) {
    const restored = restoreGlossaryTokens(exact, tokens as never);
    const { isDialogue } = preserveDialogueShell(tokenizedText);
    return style === 'natural' ? restored : applyStyleTone(restored, style, isDialogue);
  }

  // Also check if substituting tokens in a different order matches a normalized key
  const withoutTokensReplaced = restoreGlossaryTokens(tokenizedText, tokens as never);
  if (sourceLanguage === targetLanguage) {
    return withoutTokensReplaced;
  }

  // Deterministic fallback mock translation that preserves dialogue formatting & paragraph structure
  const shell = preserveDialogueShell(tokenizedText);
  const restoredCore = restoreGlossaryTokens(shell.core, tokens as never);
  const langLabel = LANGUAGE_LABELS[targetLanguage] ?? targetLanguage.toUpperCase();

  let mockSentence: string;
  if (style === 'literal') {
    mockSentence = `[Mock ${langLabel} · Literal] ${restoredCore}`;
  } else if (style === 'literary') {
    mockSentence = `[Mock ${langLabel} · Literary] ${restoredCore}`;
  } else if (style === 'concise') {
    mockSentence = `[Mock ${langLabel} · Concise] ${restoredCore}`;
  } else {
    mockSentence = `[Mock ${langLabel}] ${restoredCore}`;
  }

  return `${shell.prefix}${mockSentence}${shell.suffix}`;
}

export class MockTranslationProvider implements TranslationProvider {
  readonly descriptor: ProviderDescriptor = {
    id: 'mock-translator',
    name: 'Mock Translation Service (Local Preview)',
    vendor: 'GL:ITR Local Engine',
    status: 'mock-active',
    available: true,
    isMock: true,
    serverEnvVar: null,
    serverKeyConfigured: true,
    description:
      'Deterministic local mock translator used to verify paragraph alignment, dialogue preservation, style modes, and glossary consistency.',
    supportedStyles: ['natural', 'literary', 'literal', 'concise'],
    requiresVerificationNote:
      'Active local preview mode. Switch to a server-configured AI model or custom API endpoint when ready.',
  };

  async translateBatch(request: TranslationRequest): Promise<TranslationResponse> {
    const items: TranslationResultItem[] = request.paragraphs.map((paragraph) => {
      const prepared = prepareTextWithGlossary(paragraph.text, request.glossaryEntries);

      let translated = translateWithGlossariesAndDictionary(
        prepared.tokenizedText,
        prepared.tokens,
        request.sourceLanguage,
        request.targetLanguage,
        request.style
      );

      if (translated.includes('__GLOSSARY_TERM_')) {
        translated = restoreGlossaryTokens(translated, prepared.tokens);
      }

      const targetApplied = applyTargetTextGlossaryOverrides(
        translated,
        request.glossaryEntries,
        prepared.appliedMatches
      );

      return {
        paragraphId: paragraph.id,
        paragraphIndex: paragraph.index,
        originalText: paragraph.text,
        translatedText: targetApplied.text,
        appliedGlossaryTerms: targetApplied.appliedMatches,
      };
    });

    return {
      providerId: this.descriptor.id,
      providerLabel: this.descriptor.name,
      isMock: true,
      targetLanguage: request.targetLanguage,
      style: request.style,
      items,
    };
  }
}
