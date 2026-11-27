import type { PageCommentRecord, PageCommentReply, PageCommentVote } from './types';

export interface ParagraphSentenceSegment {
  index: number;
  text: string;
}

/**
 * Splits a paragraph into clean sentence segments across Latin, CJK, Arabic, and
 * general punctuation boundaries without altering underlying paragraph DOM tokens.
 */
export function splitParagraphSentences(rawText: string): ParagraphSentenceSegment[] {
  const normalized = rawText.replace(/\s+/g, ' ').trim();
  if (!normalized) return [];

  const segments: string[] = [];
  let buffer = '';
  const sentenceEndRegex = /[.!?。！？؟]/;
  const closingWrapperRegex = /["'”’」』）\])]/;

  for (let i = 0; i < normalized.length; i += 1) {
    const ch = normalized[i];
    buffer += ch;

    if (sentenceEndRegex.test(ch)) {
      // Consume trailing punctuation repeats (e.g. '?!', '...') or closing quotes
      while (
        i + 1 < normalized.length &&
        (sentenceEndRegex.test(normalized[i + 1]) || closingWrapperRegex.test(normalized[i + 1]))
      ) {
        i += 1;
        buffer += normalized[i];
      }

      const nextChar = normalized[i + 1];
      const isCjkTerminator = /[。！？]/.test(ch);
      if (isCjkTerminator || nextChar === undefined || /\s/.test(nextChar)) {
        const piece = buffer.trim();
        if (piece) segments.push(piece);
        buffer = '';
      }
    }
  }

  const tail = buffer.trim();
  if (tail) {
    segments.push(tail);
  }

  if (segments.length === 0) {
    return [{ index: 0, text: normalized }];
  }

  return segments.map((text, index) => ({ index, text }));
}

export function getUserThumbsVote(
  thumbsUpUids: string[],
  thumbsDownUids: string[],
  actorUid: string
): PageCommentVote {
  if (!actorUid) return 'none';
  if (thumbsUpUids.includes(actorUid)) return 'up';
  if (thumbsDownUids.includes(actorUid)) return 'down';
  return 'none';
}

export function toggleThumbsVote(
  thumbsUpUids: string[],
  thumbsDownUids: string[],
  actorUid: string,
  vote: 'up' | 'down'
): {
  thumbsUpUids: string[];
  thumbsDownUids: string[];
  userVote: PageCommentVote;
} {
  const cleanUp = thumbsUpUids.filter((u) => u !== actorUid);
  const cleanDown = thumbsDownUids.filter((u) => u !== actorUid);

  if (vote === 'up') {
    if (thumbsUpUids.includes(actorUid)) {
      return { thumbsUpUids: cleanUp, thumbsDownUids: cleanDown, userVote: 'none' };
    }
    return {
      thumbsUpUids: [...cleanUp, actorUid],
      thumbsDownUids: cleanDown,
      userVote: 'up',
    };
  }

  if (thumbsDownUids.includes(actorUid)) {
    return { thumbsUpUids: cleanUp, thumbsDownUids: cleanDown, userVote: 'none' };
  }
  return {
    thumbsUpUids: cleanUp,
    thumbsDownUids: [...cleanDown, actorUid],
    userVote: 'down',
  };
}

export function summarizeCommentVotes(
  thumbsUpUids: string[],
  thumbsDownUids: string[]
): { upCount: number; downCount: number; netScore: number } {
  const upCount = thumbsUpUids.length;
  const downCount = thumbsDownUids.length;
  return {
    upCount,
    downCount,
    netScore: upCount - downCount,
  };
}

export function appendCommentReply(
  comment: PageCommentRecord,
  reply: PageCommentReply,
  nowIso = reply.createdAt
): PageCommentRecord {
  return {
    ...comment,
    replies: [...comment.replies, reply],
    updatedAt: nowIso,
  };
}

export function createSeedPageComments(): PageCommentRecord[] {
  const baseTime = '2026-11-15T11:10:00.000Z';
  return [
    {
      id: 'pcomment-seed-1',
      bookId: 'book-rain-pavilion',
      chapterId: 'book-rain-pavilion-ch-1',
      chapterNumber: 1,
      kind: 'comment',
      targetType: 'sentence',
      paragraphId: 'book-rain-pavilion-ch-1-p-1',
      paragraphIndex: 0,
      sentenceIndex: 0,
      targetExcerpt: 'Night rain fell upon the blue-tiled eaves, washing the stone steps until they gleamed.',
      rating: null,
      authorUid: 'staff-mod-1',
      authorName: 'Mei Lin',
      text: 'The opening imagery with the wet stone steps immediately sets a quiet classical wuxia mood.',
      thumbsUpUids: ['owner-bootstrap', 'reader-sample-1'],
      thumbsDownUids: [],
      replies: [
        {
          id: 'preply-seed-1',
          authorUid: 'reader-sample-1',
          authorName: 'Clara Morales',
          text: 'Agreed — keeping "blue-tiled eaves" instead of flattening it to "roof" preserves the texture nicely.',
          thumbsUpUids: ['staff-mod-1'],
          thumbsDownUids: [],
          createdAt: '2026-11-15T11:25:00.000Z',
        },
      ],
      createdAt: baseTime,
      updatedAt: '2026-11-15T11:25:00.000Z',
    },
    {
      id: 'pcomment-seed-2',
      bookId: 'book-rain-pavilion',
      chapterId: 'book-rain-pavilion-ch-1',
      chapterNumber: 1,
      kind: 'comment',
      targetType: 'paragraph',
      paragraphId: 'book-rain-pavilion-ch-1-p-3',
      paragraphIndex: 2,
      sentenceIndex: null,
      targetExcerpt: '"Senior Brother, the formation markings before the mountain gate just flickered faintly."',
      rating: null,
      authorUid: 'reader-sample-1',
      authorName: 'Clara Morales',
      text: 'Love how subtle the inciting clue is here — a faint flicker before anyone notices.',
      thumbsUpUids: ['staff-mod-1'],
      thumbsDownUids: [],
      replies: [],
      createdAt: '2026-11-15T11:40:00.000Z',
      updatedAt: '2026-11-15T11:40:00.000Z',
    },
    {
      id: 'pcomment-seed-3',
      bookId: 'book-rain-pavilion',
      chapterId: 'book-rain-pavilion-ch-1',
      chapterNumber: 1,
      kind: 'review',
      targetType: 'page',
      paragraphId: null,
      paragraphIndex: null,
      sentenceIndex: null,
      targetExcerpt: null,
      rating: 5,
      authorUid: 'owner-bootstrap',
      authorName: 'Lantern Keeper',
      text: 'Atmospheric first chapter with clean pacing and consistent sect terminology across the translation.',
      thumbsUpUids: ['staff-mod-1', 'reader-sample-1'],
      thumbsDownUids: [],
      replies: [
        {
          id: 'preply-seed-2',
          authorUid: 'staff-pub-1',
          authorName: 'Haruki Sato',
          text: 'The Listen-Wind Technique glossary hint makes the dialogue read effortlessly.',
          thumbsUpUids: ['owner-bootstrap'],
          thumbsDownUids: [],
          createdAt: '2026-11-15T12:15:00.000Z',
        },
      ],
      createdAt: '2026-11-15T12:00:00.000Z',
      updatedAt: '2026-11-15T12:15:00.000Z',
    },
    {
      id: 'pcomment-seed-4',
      bookId: 'book-clocktower-ledger',
      chapterId: 'book-clocktower-ledger-ch-1',
      chapterNumber: 1,
      kind: 'review',
      targetType: 'page',
      paragraphId: null,
      paragraphIndex: null,
      sentenceIndex: null,
      targetExcerpt: null,
      rating: 5,
      authorUid: 'staff-pub-1',
      authorName: 'Haruki Sato',
      text: 'Crisp mystery tension right from the single bell toll in the fog.',
      thumbsUpUids: ['staff-mod-1'],
      thumbsDownUids: [],
      replies: [],
      createdAt: '2026-11-15T12:30:00.000Z',
      updatedAt: '2026-11-15T12:30:00.000Z',
    },
  ];
}
