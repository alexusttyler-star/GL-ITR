import type { Chapter, Paragraph } from './types';

const DIALOGUE_OPENERS = ['"', '“', '「', '『', '—', '«', "'"];

export function detectDialogueParagraph(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  return DIALOGUE_OPENERS.some((char) => trimmed.startsWith(char));
}

export function countWordsOrUnits(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  // Count CJK characters individually and space-delimited Latin words
  const cjkMatches = trimmed.match(/[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/g);
  const cjkCount = cjkMatches ? cjkMatches.length : 0;
  const withoutCjk = trimmed.replace(/[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/g, ' ').trim();
  const latinWords = withoutCjk ? withoutCjk.split(/\s+/).filter(Boolean).length : 0;
  return cjkCount + latinWords;
}

export function splitParagraphs(rawContent: string, chapterId: string): Paragraph[] {
  const normalized = rawContent.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  const blocks = normalized
    .split(/\n{2,}/)
    .map((block) => block.replace(/\n+/g, ' ').trim())
    .filter(Boolean);

  return blocks.map((text, index) => ({
    id: `${chapterId}-p-${index + 1}`,
    index,
    text,
    isDialogue: detectDialogueParagraph(text),
  }));
}

const CHAPTER_HEADING_REGEX = /^(?:chapter\s+\d+[^\n]*|第[一二三四五六七八九十百千万\d]+[章节回][^\n]*|#{1,3}\s+[^\n]+)$/i;

export function parseAuthorizedTextIntoChapters(
  bookId: string,
  rawText: string,
  fallbackChapterTitle = 'Chapter 1'
): Chapter[] {
  const normalized = rawText.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  const lines = normalized.split('\n');
  const sections: Array<{ title: string; bodyLines: string[] }> = [];
  let current: { title: string; bodyLines: string[] } | null = null;

  for (const line of lines) {
    const trimmed = line.trim();
    if (CHAPTER_HEADING_REGEX.test(trimmed)) {
      if (current && current.bodyLines.join('\n').trim()) {
        sections.push(current);
      }
      current = {
        title: trimmed.replace(/^#{1,3}\s+/, '').trim(),
        bodyLines: [],
      };
    } else {
      if (!current) {
        current = {
          title: fallbackChapterTitle,
          bodyLines: [],
        };
      }
      current.bodyLines.push(line);
    }
  }

  if (current && current.bodyLines.join('\n').trim()) {
    sections.push(current);
  }

  if (sections.length === 0) {
    return [];
  }

  return sections.map((section, idx) => {
    const chapterNumber = idx + 1;
    const chapterId = `${bookId}-ch-${chapterNumber}`;
    const paragraphs = splitParagraphs(section.bodyLines.join('\n'), chapterId);
    const wordCount = paragraphs.reduce((sum, p) => sum + countWordsOrUnits(p.text), 0);
    return {
      id: chapterId,
      bookId,
      chapterNumber,
      title: section.title,
      paragraphs,
      wordCount,
    };
  });
}

export function calculateBookPercentComplete(
  chapters: Array<{ id: string; paragraphs: Paragraph[] }>,
  currentChapterId: string,
  paragraphIndex: number
): number {
  if (chapters.length === 0) return 0;
  const totalParagraphs = chapters.reduce((acc, ch) => acc + Math.max(1, ch.paragraphs.length), 0);
  if (totalParagraphs === 0) return 0;

  let completed = 0;
  for (const ch of chapters) {
    const count = Math.max(1, ch.paragraphs.length);
    if (ch.id === currentChapterId) {
      const clampedIdx = Math.min(Math.max(0, paragraphIndex + 1), count);
      completed += clampedIdx;
      break;
    }
    completed += count;
  }

  return Math.min(100, Math.max(0, Math.round((completed / totalParagraphs) * 100)));
}
