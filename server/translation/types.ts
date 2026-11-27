import type {
  AppliedGlossaryMatch,
  GlossaryEntry,
  LanguageCode,
  ProviderDescriptor,
  TranslationStyle,
} from '../../shared/types';

export interface TranslationInputParagraph {
  id: string;
  index: number;
  text: string;
  isDialogue: boolean;
}

export interface TranslationRequest {
  bookId: string;
  chapterId: string;
  sourceLanguage: LanguageCode;
  targetLanguage: LanguageCode;
  style: TranslationStyle;
  paragraphs: TranslationInputParagraph[];
  glossaryEntries: GlossaryEntry[];
}

export interface TranslationResultItem {
  paragraphId: string;
  paragraphIndex: number;
  originalText: string;
  translatedText: string;
  appliedGlossaryTerms: AppliedGlossaryMatch[];
}

export interface TranslationResponse {
  providerId: string;
  providerLabel: string;
  isMock: boolean;
  targetLanguage: LanguageCode;
  style: TranslationStyle;
  items: TranslationResultItem[];
}

export interface TranslationProvider {
  readonly descriptor: ProviderDescriptor;
  translateBatch(request: TranslationRequest): Promise<TranslationResponse>;
}
