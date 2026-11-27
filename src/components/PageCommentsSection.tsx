import { useMemo, useState } from 'react';
import {
  MessageSquare,
  MessageSquarePlus,
  Reply,
  Send,
  Star,
  ThumbsDown,
  ThumbsUp,
  X,
} from 'lucide-react';
import {
  getUserThumbsVote,
  splitParagraphSentences,
  summarizeCommentVotes,
} from '../../shared/pageComments';
import { censorProfanityText } from '../../shared/contentModeration';
import type {
  PageCommentKind,
  PageCommentRecord,
  PageCommentTargetType,
} from '../../shared/types';
import { useAuth } from '../contexts/AuthContext';
import { api, getClientSessionId } from '../services/api';

export function emitPageCommentsUpdated(bookId: string, chapterId: string) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('glitr:page-comments-updated', { detail: { bookId, chapterId } })
    );
  }
}

interface CommentThreadCardProps {
  comment: PageCommentRecord;
  actorUid: string;
  compact?: boolean;
  censorProfanity?: boolean;
  onUpdated: (updated: PageCommentRecord) => void;
}

export function CommentThreadCard({
  comment,
  actorUid,
  compact = false,
  censorProfanity = true,
  onUpdated,
}: CommentThreadCardProps) {
  const [replyOpen, setReplyOpen] = useState(false);
  const [replyDraft, setReplyDraft] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const voteSummary = summarizeCommentVotes(comment.thumbsUpUids, comment.thumbsDownUids);
  const myVote = getUserThumbsVote(comment.thumbsUpUids, comment.thumbsDownUids, actorUid);

  const handleVote = async (vote: 'up' | 'down') => {
    setErrorMsg(null);
    try {
      const res = await api.votePageComment(comment.bookId, comment.id, vote);
      onUpdated(res.comment);
      emitPageCommentsUpdated(comment.bookId, comment.chapterId);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to record vote.');
    }
  };

  const handleReplyVote = async (replyId: string, vote: 'up' | 'down') => {
    setErrorMsg(null);
    try {
      const res = await api.votePageCommentReply(comment.bookId, comment.id, replyId, vote);
      onUpdated(res.comment);
      emitPageCommentsUpdated(comment.bookId, comment.chapterId);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to vote on reply.');
    }
  };

  const handleSubmitReply = async () => {
    if (!replyDraft.trim() || submitting) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await api.replyToPageComment(comment.bookId, comment.id, replyDraft.trim());
      onUpdated(res.comment);
      setReplyDraft('');
      setReplyOpen(false);
      emitPageCommentsUpdated(comment.bookId, comment.chapterId);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to post reply.');
    } finally {
      setSubmitting(false);
    }
  };

  const scopeLabel =
    comment.targetType === 'sentence' &&
    typeof comment.paragraphIndex === 'number' &&
    typeof comment.sentenceIndex === 'number'
      ? `§${comment.paragraphIndex + 1} · Sentence ${comment.sentenceIndex + 1}`
      : comment.targetType === 'paragraph' && typeof comment.paragraphIndex === 'number'
        ? `Paragraph §${comment.paragraphIndex + 1}`
        : `Ch. ${comment.chapterNumber} Page`;

  return (
    <article
      data-testid={`page-comment-card-${comment.id}`}
      className={`rounded-2xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] ${
        compact ? 'p-2.5 text-xs' : 'p-4 text-sm'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          <span className="font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] truncate">
            {comment.authorName}
          </span>
          <span className="rounded-md border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-1.5 py-0.5 text-[10px] font-medium text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
            {comment.kind === 'review' ? 'Page Review' : 'Comment'}
          </span>
          <span className="rounded-md bg-[#1E3A8A]/10 sepia:bg-[#78350F]/10 dark:bg-[#2563EB]/20 px-1.5 py-0.5 text-[10px] font-medium text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD]">
            {scopeLabel}
          </span>
          {comment.kind === 'review' && typeof comment.rating === 'number' && (
            <span
              aria-label={`Rated ${comment.rating} out of 5`}
              className="inline-flex items-center gap-0.5 rounded-md bg-slate-100 dark:bg-[#22252B] px-1.5 py-0.5 text-[10px] font-semibold text-[#1C1917] dark:text-[#ECEAE4]"
            >
              <Star className="h-3 w-3 fill-current text-[#1E3A8A] dark:text-[#93C5FD]" aria-hidden="true" />
              <span>{comment.rating}/5</span>
            </span>
          )}
        </div>
        <time className="shrink-0 whitespace-nowrap pt-0.5 text-[10px] text-[#78716C] sepia:text-[#786552] dark:text-[#8E8A82]">
          {comment.createdAt.slice(0, 10)}
        </time>
      </div>

      {comment.targetExcerpt && (
        <blockquote className="mt-2 rounded-xl border-l-2 border-[#1E3A8A]/50 sepia:border-[#78350F]/50 dark:border-[#60A5FA]/50 bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-2.5 py-1.5 text-[11px] italic text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95] line-clamp-2">
          “{comment.targetExcerpt}”
        </blockquote>
      )}

      <p
        className={`mt-2 leading-relaxed text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] ${
          compact ? 'text-xs' : 'text-sm'
        }`}
      >
        {censorProfanityText(comment.text, censorProfanity)}
      </p>

      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => void handleVote('up')}
          aria-pressed={myVote === 'up'}
          aria-label={`Thumbs up comment by ${comment.authorName} (${voteSummary.upCount})`}
          data-testid={`comment-thumbs-up-${comment.id}`}
          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
            myVote === 'up'
              ? 'border-[#1E3A8A] dark:border-[#60A5FA] bg-[#1E3A8A]/10 dark:bg-[#2563EB]/20 text-[#1E3A8A] dark:text-[#93C5FD]'
              : 'border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95] hover:border-[#1E3A8A]/50'
          }`}
        >
          <ThumbsUp className="h-3 w-3" aria-hidden="true" />
          <span className="tabular-nums">{voteSummary.upCount}</span>
        </button>

        <button
          type="button"
          onClick={() => void handleVote('down')}
          aria-pressed={myVote === 'down'}
          aria-label={`Thumbs down comment by ${comment.authorName} (${voteSummary.downCount})`}
          data-testid={`comment-thumbs-down-${comment.id}`}
          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
            myVote === 'down'
              ? 'border-red-500/70 bg-red-50 dark:bg-red-950/35 text-red-700 dark:text-red-300'
              : 'border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95] hover:border-red-400/50'
          }`}
        >
          <ThumbsDown className="h-3 w-3" aria-hidden="true" />
          <span className="tabular-nums">{voteSummary.downCount}</span>
        </button>

        <button
          type="button"
          onClick={() => setReplyOpen((prev) => !prev)}
          aria-expanded={replyOpen}
          data-testid={`comment-reply-toggle-${comment.id}`}
          className="inline-flex items-center gap-1 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] px-2 py-1 text-[11px] font-medium text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95] hover:text-[#1C1917] dark:hover:text-[#ECEAE4] cursor-pointer"
        >
          <Reply className="h-3 w-3" aria-hidden="true" />
          <span>
            Reply{comment.replies.length > 0 ? ` (${comment.replies.length})` : ''}
          </span>
        </button>
      </div>

      {errorMsg && (
        <p className="mt-1.5 text-[11px] text-red-600 dark:text-red-300">{errorMsg}</p>
      )}

      {replyOpen && (
        <div className="mt-2.5 flex gap-1.5">
          <input
            type="text"
            value={replyDraft}
            onChange={(e) => setReplyDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void handleSubmitReply();
              }
            }}
            placeholder={`Reply to ${comment.authorName}...`}
            aria-label={`Reply to ${comment.authorName}`}
            data-testid={`comment-reply-input-${comment.id}`}
            className="flex-1 rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-2.5 py-1.5 text-xs text-[#1C1917] dark:text-[#ECEAE4]"
          />
          <button
            type="button"
            disabled={!replyDraft.trim() || submitting}
            onClick={() => void handleSubmitReply()}
            aria-label="Post reply"
            data-testid={`comment-reply-submit-${comment.id}`}
            className="inline-flex items-center gap-1 rounded-xl bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#2563EB] px-3 py-1.5 text-xs font-medium text-white disabled:opacity-45 cursor-pointer"
          >
            <Send className="h-3 w-3" aria-hidden="true" />
            <span>Post</span>
          </button>
        </div>
      )}

      {comment.replies.length > 0 && (
        <div className="mt-2.5 space-y-2 border-l-2 border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] pl-3">
          {comment.replies.map((reply) => {
            const replyVotes = summarizeCommentVotes(
              reply.thumbsUpUids,
              reply.thumbsDownUids
            );
            const myReplyVote = getUserThumbsVote(
              reply.thumbsUpUids,
              reply.thumbsDownUids,
              actorUid
            );
            return (
              <div
                key={reply.id}
                data-testid={`comment-reply-item-${reply.id}`}
                className="rounded-xl bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-2.5 py-2 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
                    {reply.authorName}
                  </span>
                  <span className="text-[10px] text-[#78716C] dark:text-[#8E8A82]">
                    {reply.createdAt.slice(0, 10)}
                  </span>
                </div>
                <p className="mt-1 text-[#3F3A36] sepia:text-[#3B2F23] dark:text-[#D5D2CA]">
                  {censorProfanityText(reply.text, censorProfanity)}
                </p>
                <div className="mt-1.5 flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleReplyVote(reply.id, 'up')}
                    aria-pressed={myReplyVote === 'up'}
                    aria-label={`Thumbs up reply by ${reply.authorName} (${replyVotes.upCount})`}
                    data-testid={`reply-thumbs-up-${reply.id}`}
                    className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-medium cursor-pointer ${
                      myReplyVote === 'up'
                        ? 'border-[#1E3A8A] dark:border-[#60A5FA] bg-[#1E3A8A]/10 text-[#1E3A8A] dark:text-[#93C5FD]'
                        : 'border-[#E5DFD3] dark:border-[#2D3139] text-[#57534E] dark:text-[#A19E95]'
                    }`}
                  >
                    <ThumbsUp className="h-2.5 w-2.5" aria-hidden="true" />
                    <span className="tabular-nums">{replyVotes.upCount}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleReplyVote(reply.id, 'down')}
                    aria-pressed={myReplyVote === 'down'}
                    aria-label={`Thumbs down reply by ${reply.authorName} (${replyVotes.downCount})`}
                    data-testid={`reply-thumbs-down-${reply.id}`}
                    className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-medium cursor-pointer ${
                      myReplyVote === 'down'
                        ? 'border-red-500/70 bg-red-50 dark:bg-red-950/35 text-red-700 dark:text-red-300'
                        : 'border-[#E5DFD3] dark:border-[#2D3139] text-[#57534E] dark:text-[#A19E95]'
                    }`}
                  >
                    <ThumbsDown className="h-2.5 w-2.5" aria-hidden="true" />
                    <span className="tabular-nums">{replyVotes.downCount}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </article>
  );
}

interface ParagraphCommentDrawerProps {
  bookId: string;
  chapterId: string;
  chapterNumber: number;
  paragraphId: string;
  paragraphIndex: number;
  originalText: string;
  translatedText?: string;
  existingComments: PageCommentRecord[];
  censorProfanity?: boolean;
  onClose: () => void;
  onCommentCreated: (comment: PageCommentRecord) => void;
  onCommentUpdated: (comment: PageCommentRecord) => void;
}

export function ParagraphCommentDrawer({
  bookId,
  chapterId,
  chapterNumber,
  paragraphId,
  paragraphIndex,
  originalText,
  translatedText,
  existingComments,
  censorProfanity = true,
  onClose,
  onCommentCreated,
  onCommentUpdated,
}: ParagraphCommentDrawerProps) {
  const { user } = useAuth();
  const actorUid = user?.uid ?? getClientSessionId();

  const [sourceLangChoice, setSourceLangChoice] = useState<'translated' | 'original'>(
    translatedText ? 'translated' : 'original'
  );

  const activeText =
    sourceLangChoice === 'translated' && translatedText ? translatedText : originalText;

  const sentences = useMemo(() => splitParagraphSentences(activeText), [activeText]);

  const [targetScope, setTargetScope] = useState<'paragraph' | 'sentence'>('paragraph');
  const [selectedSentenceIdx, setSelectedSentenceIdx] = useState<number>(0);
  const [draft, setDraft] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const selectedExcerpt =
    targetScope === 'sentence'
      ? sentences[selectedSentenceIdx]?.text ?? activeText
      : activeText;

  const handleSubmit = async () => {
    if (!draft.trim() || submitting) return;
    setSubmitting(true);
    setErrMsg(null);
    try {
      const res = await api.createPageComment(bookId, {
        chapterId,
        chapterNumber,
        kind: 'comment',
        targetType: targetScope,
        paragraphId,
        paragraphIndex,
        sentenceIndex: targetScope === 'sentence' ? selectedSentenceIdx : null,
        targetExcerpt: selectedExcerpt,
        text: draft.trim(),
      });
      onCommentCreated(res.comment);
      setDraft('');
      emitPageCommentsUpdated(bookId, chapterId);
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Unable to save comment.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      data-testid="paragraph-comment-drawer"
      onPointerDown={(e) => e.stopPropagation()}
      onMouseUp={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      className="mt-3 rounded-2xl border border-[#D6CEBE] sepia:border-[#D5C3A1] dark:border-[#3A3F4B] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#16181D] p-3.5 text-xs shadow-sm"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
          <MessageSquarePlus className="h-3.5 w-3.5 text-[#1E3A8A] dark:text-[#93C5FD]" aria-hidden="true" />
          <span>Comment on Paragraph §{paragraphIndex + 1}</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close paragraph comment panel"
          className="rounded-lg p-1 text-[#57534E] hover:bg-[#E5DFD3]/60 dark:hover:bg-[#22252B] cursor-pointer"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* Scope Selection: Whole Paragraph vs Specific Sentence */}
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Comment scope">
          <button
            type="button"
            onClick={() => setTargetScope('paragraph')}
            aria-pressed={targetScope === 'paragraph'}
            data-testid={`scope-paragraph-btn-${paragraphIndex}`}
            className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
              targetScope === 'paragraph'
                ? 'border-[#1E3A8A] dark:border-[#60A5FA] bg-[#1E3A8A] dark:bg-[#2563EB] text-white'
                : 'border-[#E5DFD3] dark:border-[#2D3139] bg-[#FFFFFF] dark:bg-[#1A1C20] text-[#57534E] dark:text-[#A19E95]'
            }`}
          >
            Whole Paragraph
          </button>
          <button
            type="button"
            onClick={() => {
              setTargetScope('sentence');
              setSelectedSentenceIdx(0);
            }}
            aria-pressed={targetScope === 'sentence'}
            data-testid={`scope-sentence-btn-${paragraphIndex}`}
            className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
              targetScope === 'sentence'
                ? 'border-[#1E3A8A] dark:border-[#60A5FA] bg-[#1E3A8A] dark:bg-[#2563EB] text-white'
                : 'border-[#E5DFD3] dark:border-[#2D3139] bg-[#FFFFFF] dark:bg-[#1A1C20] text-[#57534E] dark:text-[#A19E95]'
            }`}
          >
            Specific Sentence ({sentences.length})
          </button>
        </div>

        {translatedText && (
          <button
            type="button"
            onClick={() =>
              setSourceLangChoice((prev) => (prev === 'translated' ? 'original' : 'translated'))
            }
            className="text-[11px] font-medium text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD] hover:underline cursor-pointer"
          >
            {sourceLangChoice === 'translated' ? 'Switch to Original Text' : 'Switch to Translation'}
          </button>
        )}
      </div>

      {targetScope === 'sentence' && sentences.length > 0 && (
        <div
          className="mt-2 space-y-1.5"
          role="radiogroup"
          aria-label="Choose sentence to comment on"
        >
          {sentences.map((seg) => {
            const active = selectedSentenceIdx === seg.index;
            return (
              <button
                key={seg.index}
                type="button"
                role="radio"
                aria-checked={active}
                data-testid={`pick-sentence-${paragraphIndex}-${seg.index}`}
                onClick={() => setSelectedSentenceIdx(seg.index)}
                className={`w-full text-left rounded-xl border px-2.5 py-1.5 text-[11px] leading-snug transition-colors cursor-pointer ${
                  active
                    ? 'border-[#1E3A8A] dark:border-[#60A5FA] bg-[#1E3A8A]/10 dark:bg-[#2563EB]/20 text-[#1C1917] dark:text-[#ECEAE4]'
                    : 'border-[#E5DFD3] dark:border-[#2D3139] bg-[#FFFFFF] dark:bg-[#1A1C20] text-[#57534E] dark:text-[#A19E95]'
                }`}
              >
                <span className="font-semibold text-[#1E3A8A] dark:text-[#93C5FD] mr-1.5">
                  S{seg.index + 1}:
                </span>
                <span>{seg.text}</span>
              </button>
            );
          })}
        </div>
      )}

      <div className="mt-2.5 flex flex-col sm:flex-row gap-2">
        <textarea
          rows={2}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={
            targetScope === 'sentence'
              ? `Comment on Sentence ${selectedSentenceIdx + 1}...`
              : `Comment on Paragraph §${paragraphIndex + 1}...`
          }
          aria-label="Paragraph or sentence comment text"
          data-testid={`paragraph-comment-input-${paragraphIndex}`}
          className="flex-1 rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] px-3 py-2 text-xs text-[#1C1917] dark:text-[#ECEAE4]"
        />
        <button
          type="button"
          disabled={!draft.trim() || submitting}
          onClick={() => void handleSubmit()}
          data-testid={`paragraph-comment-submit-${paragraphIndex}`}
          className="self-end inline-flex items-center gap-1.5 rounded-xl bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#2563EB] px-3.5 py-2 text-xs font-medium text-white disabled:opacity-45 cursor-pointer"
        >
          <Send className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{submitting ? 'Posting...' : 'Post'}</span>
        </button>
      </div>

      {errMsg && <p className="mt-1.5 text-[11px] text-red-600 dark:text-red-300">{errMsg}</p>}

      {existingComments.length > 0 && (
        <div className="mt-3 space-y-2 border-t border-[#E5DFD3] dark:border-[#2D3139] pt-2.5">
          {existingComments.map((c) => (
            <CommentThreadCard
              key={c.id}
              comment={c}
              actorUid={actorUid}
              compact
              censorProfanity={censorProfanity}
              onUpdated={onCommentUpdated}
            />
          ))}
        </div>
      )}
    </div>
  );
}

interface PageCommentsSectionProps {
  bookId: string;
  chapterId: string;
  chapterNumber: number;
  comments: PageCommentRecord[];
  loading: boolean;
  censorProfanity?: boolean;
  onCommentCreated: (comment: PageCommentRecord) => void;
  onCommentUpdated: (comment: PageCommentRecord) => void;
}

export function PageCommentsSection({
  bookId,
  chapterId,
  chapterNumber,
  comments,
  loading,
  censorProfanity = true,
  onCommentCreated,
  onCommentUpdated,
}: PageCommentsSectionProps) {
  const { user } = useAuth();
  const actorUid = user?.uid ?? getClientSessionId();

  const [filterKind, setFilterKind] = useState<'all' | PageCommentKind>('all');
  const [composeKind, setComposeKind] = useState<PageCommentKind>('comment');
  const [reviewRating, setReviewRating] = useState<number>(5);
  const [draft, setDraft] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const commentCount = useMemo(
    () => comments.filter((c) => c.kind === 'comment').length,
    [comments]
  );
  const reviewCount = useMemo(
    () => comments.filter((c) => c.kind === 'review').length,
    [comments]
  );

  const visibleComments = useMemo(() => {
    if (filterKind === 'all') return comments;
    return comments.filter((c) => c.kind === filterKind);
  }, [comments, filterKind]);

  const handleSubmit = async () => {
    if (!draft.trim() || submitting) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await api.createPageComment(bookId, {
        chapterId,
        chapterNumber,
        kind: composeKind,
        targetType: 'page' as PageCommentTargetType,
        rating: composeKind === 'review' ? reviewRating : null,
        text: draft.trim(),
      });
      onCommentCreated(res.comment);
      setDraft('');
      emitPageCommentsUpdated(bookId, chapterId);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to submit.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      id="reader-page-comments"
      data-testid="page-comments-section"
      aria-label="Page comments and page reviews"
      onClick={(e) => e.stopPropagation()}
      onMouseUp={(e) => e.stopPropagation()}
      className="mt-10 rounded-3xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF]/85 sepia:bg-[#FAF4E4]/90 dark:bg-[#1A1C20]/85 p-4 sm:p-6 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-reading text-lg font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
            <MessageSquare className="h-4 w-4 text-[#1E3A8A] dark:text-[#93C5FD]" aria-hidden="true" />
            <span>Page Comments &amp; Page Reviews</span>
          </h2>
          <p className="mt-0.5 text-xs text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
            Chapter {chapterNumber} · Thumbs up/down or reply to notes and sentence comments.
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] p-1 text-xs">
          {(
            [
              { id: 'all', label: `All (${comments.length})` },
              { id: 'comment', label: `Comments (${commentCount})` },
              { id: 'review', label: `Reviews (${reviewCount})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterKind(tab.id)}
              data-testid={`page-comments-filter-${tab.id}`}
              className={`rounded-lg px-2.5 py-1 font-medium cursor-pointer ${
                filterKind === tab.id
                  ? 'bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#2563EB] text-white'
                  : 'text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Composer for Page Comment or Page Review */}
      <div className="mt-4 rounded-2xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5" role="group" aria-label="Entry type">
            <button
              type="button"
              onClick={() => setComposeKind('comment')}
              data-testid="compose-kind-comment"
              className={`rounded-lg border px-2.5 py-1 text-xs font-medium cursor-pointer ${
                composeKind === 'comment'
                  ? 'border-[#1E3A8A] bg-[#1E3A8A] dark:bg-[#2563EB] text-white'
                  : 'border-[#E5DFD3] dark:border-[#2D3139] bg-[#FFFFFF] dark:bg-[#1A1C20] text-[#57534E] dark:text-[#A19E95]'
              }`}
            >
              Page Comment
            </button>
            <button
              type="button"
              onClick={() => setComposeKind('review')}
              data-testid="compose-kind-review"
              className={`rounded-lg border px-2.5 py-1 text-xs font-medium cursor-pointer ${
                composeKind === 'review'
                  ? 'border-[#1E3A8A] bg-[#1E3A8A] dark:bg-[#2563EB] text-white'
                  : 'border-[#E5DFD3] dark:border-[#2D3139] bg-[#FFFFFF] dark:bg-[#1A1C20] text-[#57534E] dark:text-[#A19E95]'
              }`}
            >
              Page Review
            </button>
          </div>

          {composeKind === 'review' && (
            <div className="flex items-center gap-1" role="group" aria-label="Page review star rating">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setReviewRating(star)}
                  aria-label={`Rate ${star} stars`}
                  aria-pressed={reviewRating >= star}
                  className="p-0.5 cursor-pointer"
                >
                  <Star
                    className={`h-4 w-4 ${
                      reviewRating >= star
                        ? 'fill-[#1E3A8A] text-[#1E3A8A] dark:fill-[#60A5FA] dark:text-[#60A5FA]'
                        : 'text-[#A8A29E]'
                    }`}
                    aria-hidden="true"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="mt-2.5 flex flex-col sm:flex-row gap-2">
          <textarea
            rows={2}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={
              composeKind === 'review'
                ? 'Share your review of this chapter page...'
                : 'Add a comment on this page...'
            }
            aria-label={composeKind === 'review' ? 'Page review text' : 'Page comment text'}
            data-testid="page-comment-composer-input"
            className="flex-1 rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] px-3 py-2 text-xs text-[#1C1917] dark:text-[#ECEAE4]"
          />
          <button
            type="button"
            disabled={!draft.trim() || submitting}
            onClick={() => void handleSubmit()}
            data-testid="page-comment-composer-submit"
            className="self-end inline-flex items-center gap-1.5 rounded-xl bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#2563EB] px-4 py-2 text-xs font-medium text-white disabled:opacity-45 cursor-pointer"
          >
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{submitting ? 'Posting...' : composeKind === 'review' ? 'Post Review' : 'Post Comment'}</span>
          </button>
        </div>

        {errorMsg && <p className="mt-1.5 text-[11px] text-red-600 dark:text-red-300">{errorMsg}</p>}
      </div>

      <div className="mt-4 space-y-3">
        {loading && (
          <p className="text-xs text-[#57534E] dark:text-[#A19E95]">Loading page comments...</p>
        )}
        {!loading && visibleComments.length === 0 && (
          <p className="text-xs text-[#57534E] dark:text-[#A19E95]">
            No {filterKind === 'review' ? 'page reviews' : 'comments'} yet on this chapter page.
          </p>
        )}
        {visibleComments.map((item) => (
          <CommentThreadCard
            key={item.id}
            comment={item}
            actorUid={actorUid}
            onUpdated={onCommentUpdated}
          />
        ))}
      </div>
    </section>
  );
}
