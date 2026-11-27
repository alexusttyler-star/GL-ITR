import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendCommentReply,
  createSeedPageComments,
  getUserThumbsVote,
  splitParagraphSentences,
  summarizeCommentVotes,
  toggleThumbsVote,
} from './pageComments';

test('splitParagraphSentences splits English and quoted sentences accurately', () => {
  const parts = splitParagraphSentences(
    'Rain fell on the stone steps. "Did you see the seal flicker?" Yes, just once!'
  );
  assert.equal(parts.length, 3);
  assert.equal(parts[0].text, 'Rain fell on the stone steps.');
  assert.equal(parts[1].text, '"Did you see the seal flicker?"');
  assert.equal(parts[2].text, 'Yes, just once!');
});

test('splitParagraphSentences splits CJK sentences without spaces', () => {
  const parts = splitParagraphSentences('夜雨落在青瓦檐上。顾清晏停下脚步！「刚才那是阵纹？」');
  assert.equal(parts.length, 3);
  assert.equal(parts[0].text, '夜雨落在青瓦檐上。');
  assert.equal(parts[1].text, '顾清晏停下脚步！');
  assert.equal(parts[2].text, '「刚才那是阵纹？」');
});

test('toggleThumbsVote is mutually exclusive and toggles off on repeat', () => {
  const up1 = toggleThumbsVote([], [], 'u1', 'up');
  assert.deepEqual(up1.thumbsUpUids, ['u1']);
  assert.deepEqual(up1.thumbsDownUids, []);
  assert.equal(up1.userVote, 'up');

  // Switch to thumbs down
  const down1 = toggleThumbsVote(up1.thumbsUpUids, up1.thumbsDownUids, 'u1', 'down');
  assert.deepEqual(down1.thumbsUpUids, []);
  assert.deepEqual(down1.thumbsDownUids, ['u1']);
  assert.equal(down1.userVote, 'down');

  // Repeat thumbs down removes it
  const cleared = toggleThumbsVote(down1.thumbsUpUids, down1.thumbsDownUids, 'u1', 'down');
  assert.deepEqual(cleared.thumbsUpUids, []);
  assert.deepEqual(cleared.thumbsDownUids, []);
  assert.equal(cleared.userVote, 'none');

  assert.equal(getUserThumbsVote(['u2'], ['u1'], 'u1'), 'down');
  assert.deepEqual(summarizeCommentVotes(['u2', 'u3'], ['u1']), {
    upCount: 2,
    downCount: 1,
    netScore: 1,
  });
});

test('appendCommentReply appends reply and updates timestamp', () => {
  const seed = createSeedPageComments()[1];
  const updated = appendCommentReply(seed, {
    id: 'reply-test',
    authorUid: 'u9',
    authorName: 'Reader Nine',
    text: 'Great observation!',
    thumbsUpUids: [],
    thumbsDownUids: [],
    createdAt: '2026-11-18T10:00:00.000Z',
  });
  assert.equal(updated.replies.length, seed.replies.length + 1);
  assert.equal(updated.replies[updated.replies.length - 1].text, 'Great observation!');
  assert.equal(updated.updatedAt, '2026-11-18T10:00:00.000Z');
});
