import type {
  Book,
  GlossaryEntry,
  LanguageCode,
  TranslatedParagraph,
  TranslationProgressInfo,
  TranslationStyle,
  UserSettings,
} from '../../shared/types';
import { repository } from '../db/repository';
import { translationEngine } from './engine';

const activeProgressMap = new Map<string, TranslationProgressInfo>();

export function getBookTranslationStatus(bookId: string): TranslationProgressInfo | undefined {
  return activeProgressMap.get(bookId);
}

async function translateChapterIfMissing(params: {
  book: Book;
  chapterIndex: number;
  targetLanguage: LanguageCode;
  style: TranslationStyle;
  providerId: string;
  glossaryEntries: GlossaryEntry[];
  settings: UserSettings;
  force?: boolean;
}): Promise<{
  translated: boolean;
  providerId: string;
  providerLabel: string;
  isMock: boolean;
}> {
  const chapter = params.book.chapters[params.chapterIndex];
  if (!chapter || chapter.paragraphs.length === 0) {
    return {
      translated: false,
      providerId: params.providerId,
      providerLabel: params.providerId,
      isMock: params.providerId === 'mock-translator',
    };
  }

  const existing = params.force
    ? {}
    : await repository.getTranslationsForChapter(
        chapter.id,
        params.targetLanguage,
        params.style,
        params.providerId
      );

  const missingParagraphs = params.force
    ? chapter.paragraphs
    : chapter.paragraphs.filter((p) => !existing[p.id]);
  if (missingParagraphs.length === 0) {
    return {
      translated: false,
      providerId: params.providerId,
      providerLabel: params.providerId,
      isMock: params.providerId === 'mock-translator',
    };
  }

  const engineResponse = await translationEngine.translate(
    {
      bookId: params.book.id,
      chapterId: chapter.id,
      sourceLanguage: params.book.sourceLanguage,
      targetLanguage: params.targetLanguage,
      style: params.style,
      paragraphs: missingParagraphs,
      glossaryEntries: params.glossaryEntries,
    },
    params.providerId,
    params.settings
  );

  const now = new Date().toISOString();
  const savedItems: TranslatedParagraph[] = engineResponse.items.map((item) => ({
    paragraphId: item.paragraphId,
    paragraphIndex: item.paragraphIndex,
    originalText: item.originalText,
    translatedText: item.translatedText,
    targetLanguage: engineResponse.targetLanguage,
    style: engineResponse.style,
    providerId: engineResponse.providerId,
    providerLabel: engineResponse.providerLabel,
    isMock: engineResponse.isMock,
    appliedGlossaryTerms: item.appliedGlossaryTerms,
    translatedAt: now,
  }));

  await repository.saveTranslations(
    chapter.id,
    engineResponse.targetLanguage,
    engineResponse.style,
    engineResponse.providerId,
    savedItems
  );
  return {
    translated: true,
    providerId: engineResponse.providerId,
    providerLabel: engineResponse.providerLabel,
    isMock: engineResponse.isMock,
  };
}

/**
 * Translates the priority chapter immediately so reading begins without waiting,
 * then finishes any remaining chapters of the book in the background while
 * updating per-book translation progress.
 */
export async function ensureChapterAndQueueBook(params: {
  bookId: string;
  priorityChapterId?: string;
  targetLanguage?: LanguageCode;
  style?: TranslationStyle;
  providerId?: string;
  actorUid?: string | null;
}): Promise<TranslationProgressInfo> {
  const settings = await repository.getSettings();
  const targetLanguage = params.targetLanguage ?? settings.preferredTranslationLanguage;
  const style = params.style ?? settings.translationStyle;
  const providerId = params.providerId ?? settings.activeProviderId;

  const book = await repository.getBook(params.bookId);
  if (!book) {
    return {
      bookId: params.bookId,
      totalChapters: 0,
      translatedChapters: 0,
      status: 'complete',
    };
  }

  const glossaryEntries = await repository.getGlossary(book.id, params.actorUid);
  const totalChapters = book.chapters.length;
  const priorityIndex = params.priorityChapterId
    ? Math.max(
        0,
        book.chapters.findIndex((c) => c.id === params.priorityChapterId)
      )
    : 0;

  // 1. Immediately translate the priority chapter so it is viewable right away
  await translateChapterIfMissing({
    book,
    chapterIndex: priorityIndex,
    targetLanguage,
    style,
    providerId,
    glossaryEntries,
    settings,
  });

  // 2. Count how many chapters are already cached
  let translatedCount = 0;
  const remainingIndices: number[] = [];
  for (let i = 0; i < totalChapters; i++) {
    const ch = book.chapters[i];
    const existing = await repository.getTranslationsForChapter(
      ch.id,
      targetLanguage,
      style,
      providerId
    );
    const complete = ch.paragraphs.every((p) => Boolean(existing[p.id]));
    if (complete) {
      translatedCount += 1;
    } else {
      remainingIndices.push(i);
    }
  }

  if (remainingIndices.length === 0) {
    const done: TranslationProgressInfo = {
      bookId: book.id,
      totalChapters,
      translatedChapters: totalChapters,
      status: 'complete',
    };
    activeProgressMap.set(book.id, done);
    return done;
  }

  const initialProgress: TranslationProgressInfo = {
    bookId: book.id,
    totalChapters,
    translatedChapters: translatedCount,
    status: 'translating',
  };
  activeProgressMap.set(book.id, initialProgress);

  // 3. Queue remaining chapters in background without blocking the active chapter render
  void (async () => {
    let completed = translatedCount;
    for (const idx of remainingIndices) {
      try {
        await translateChapterIfMissing({
          book,
          chapterIndex: idx,
          targetLanguage,
          style,
          providerId,
          glossaryEntries,
          settings,
        });
        completed += 1;
        activeProgressMap.set(book.id, {
          bookId: book.id,
          totalChapters,
          translatedChapters: completed,
          status: completed >= totalChapters ? 'complete' : 'translating',
        });
      } catch {
        // Keep partial progress without crashing background queue
      }
    }
    activeProgressMap.set(book.id, {
      bookId: book.id,
      totalChapters,
      translatedChapters: totalChapters,
      status: 'complete',
    });
  })();

  return initialProgress;
}

/**
 * Ensures every chapter and paragraph of a book is translated synchronously.
 */
export async function ensureBookTranslated(params: {
  bookId: string;
  targetLanguage?: LanguageCode;
  style?: TranslationStyle;
  providerId?: string;
}): Promise<{
  targetLanguage: LanguageCode;
  style: TranslationStyle;
  providerId: string;
}> {
  const settings = await repository.getSettings();
  const targetLanguage = params.targetLanguage ?? settings.preferredTranslationLanguage;
  const style = params.style ?? settings.translationStyle;
  const providerId = params.providerId ?? settings.activeProviderId;

  const book = await repository.getBook(params.bookId);
  if (!book) {
    return { targetLanguage, style, providerId };
  }

  const glossaryEntries = await repository.getGlossary(book.id);
  for (let i = 0; i < book.chapters.length; i++) {
    await translateChapterIfMissing({
      book,
      chapterIndex: i,
      targetLanguage,
      style,
      providerId,
      glossaryEntries,
      settings,
    });
  }

  activeProgressMap.set(book.id, {
    bookId: book.id,
    totalChapters: book.chapters.length,
    translatedChapters: book.chapters.length,
    status: 'complete',
  });

  return { targetLanguage, style, providerId };
}

/**
 * Pre-translates all books currently in the repository using the user's
 * active settings so they are immediately ready to read.
 */
export async function warmAllBooksTranslations(): Promise<void> {
  const books = await repository.getBooks();
  const settings = await repository.getSettings();
  for (const book of books) {
    await ensureBookTranslated({
      bookId: book.id,
      targetLanguage: settings.preferredTranslationLanguage,
      style: settings.translationStyle,
      providerId: settings.activeProviderId,
    });
  }
}

export async function retranslateChapterOrBook(params: {
  bookId: string;
  scope: 'chapter' | 'book';
  chapterId?: string;
  targetLanguage?: LanguageCode;
  style?: TranslationStyle;
  providerId?: string;
  actorUid?: string | null;
}): Promise<{
  scope: 'chapter' | 'book';
  chaptersTranslated: number;
  targetLanguage: LanguageCode;
  style: TranslationStyle;
  providerId: string;
  providerLabel: string;
  isMock: boolean;
  translations: Record<string, TranslatedParagraph>;
}> {
  const settings = await repository.getSettings();
  const targetLanguage = params.targetLanguage ?? settings.preferredTranslationLanguage;
  const style = params.style ?? settings.translationStyle;
  let resolvedProviderId = params.providerId ?? settings.activeProviderId;

  const providerCatalog = translationEngine.listProviders(settings);
  const chosenDescriptor = providerCatalog.find((p) => p.id === resolvedProviderId);
  if (!chosenDescriptor || !chosenDescriptor.available) {
    if (params.providerId && params.providerId !== 'mock-translator') {
      throw new Error(
        chosenDescriptor?.requiresVerificationNote ||
          `Selected translation provider "${resolvedProviderId}" is unavailable.`
      );
    }
    resolvedProviderId = 'mock-translator';
  }

  const book = await repository.getBook(params.bookId);
  if (!book) {
    throw new Error('Book not found.');
  }

  const glossaryEntries = await repository.getGlossary(book.id, params.actorUid);

  let targetIndices: number[] = [];
  if (params.scope === 'chapter') {
    const idx = params.chapterId
      ? book.chapters.findIndex((c) => c.id === params.chapterId)
      : 0;
    if (idx < 0) {
      throw new Error('Chapter not found.');
    }
    targetIndices = [idx];
  } else {
    targetIndices = book.chapters.map((_, idx) => idx);
  }

  let chaptersTranslated = 0;
  let lastMeta = {
    providerId: resolvedProviderId,
    providerLabel: chosenDescriptor?.name || resolvedProviderId,
    isMock: resolvedProviderId === 'mock-translator',
  };

  for (const chapterIndex of targetIndices) {
    const res = await translateChapterIfMissing({
      book,
      chapterIndex,
      targetLanguage,
      style,
      providerId: resolvedProviderId,
      glossaryEntries,
      settings,
      force: true,
    });
    lastMeta = {
      providerId: res.providerId,
      providerLabel: res.providerLabel,
      isMock: res.isMock,
    };
    if (res.translated) {
      chaptersTranslated += 1;
    }
  }

  if (params.scope === 'book') {
    activeProgressMap.set(book.id, {
      bookId: book.id,
      totalChapters: book.chapters.length,
      translatedChapters: book.chapters.length,
      status: 'complete',
    });
  }

  const activeChapterId =
    params.chapterId && book.chapters.some((c) => c.id === params.chapterId)
      ? params.chapterId
      : book.chapters[targetIndices[0] ?? 0]?.id;

  const translations = activeChapterId
    ? await repository.getTranslationsForChapter(
        activeChapterId,
        targetLanguage,
        style,
        lastMeta.providerId
      )
    : {};

  return {
    scope: params.scope,
    chaptersTranslated,
    targetLanguage,
    style,
    providerId: lastMeta.providerId,
    providerLabel: lastMeta.providerLabel,
    isMock: lastMeta.isMock,
    translations,
  };
}

