import test from 'node:test';
import assert from 'node:assert/strict';
import {
  agentCheckInputSchema,
  feedbackResolutionInputSchema,
  reviewDecisionInputSchema,
  reviewFeedbackSchema,
} from '../../../packages/contracts/src/knowledge-review';

const decision = { subjectType: 'ARTICLE', decision: 'APPROVED', version: 'a'.repeat(64) };
const check = {
  question: '[TEST] Câu hỏi tổng hợp',
  answer: '[TEST] Câu trả lời tổng hợp',
  references: [{ name: '[TEST] Nguồn', url: 'https://example.invalid/source' }],
  verdict: 'PASS',
};
const feedback = {
  id: '00000000-0000-4000-8000-000000000043',
  reason: 'OTHER',
  note: '[TEST] Ghi chú đã ẩn danh',
  sharedQuestion: null,
  sharedAnswer: null,
  status: 'OPEN',
  createdAt: '2026-12-06T08:00:00.000Z',
  resolvedAt: null,
};

test('returning content requires a nonblank reason; approval keeps its optional note', () => {
  assert.equal(reviewDecisionInputSchema.parse(decision).note, '');
  for (const note of ['', ' \n\t ', '\u00a0\u2003\uFEFF']) {
    assert.equal(
      reviewDecisionInputSchema.safeParse({ ...decision, decision: 'RETURNED', note }).success,
      false,
    );
  }
  const returned = reviewDecisionInputSchema.parse({
    ...decision,
    subjectType: 'RULE',
    decision: 'RETURNED',
    note: '  Cần sửa nguồn  ',
  });
  assert.equal(returned.note, 'Cần sửa nguồn');
  assert.equal(
    reviewDecisionInputSchema.safeParse({ ...decision, note: 'x'.repeat(3001) }).success,
    false,
  );
  assert.equal(
    reviewDecisionInputSchema.safeParse({ ...decision, note: 'bad\0text' }).success,
    false,
  );
});

test('a review needs an exact snapshot token and cannot treat feedback as a publication decision', () => {
  for (const version of ['', 'a'.repeat(63), 'G'.repeat(64), 'A'.repeat(64)]) {
    assert.equal(reviewDecisionInputSchema.safeParse({ ...decision, version }).success, false);
  }
  assert.equal(
    reviewDecisionInputSchema.safeParse({ ...decision, subjectType: 'CHUNK' }).success,
    true,
  );
  for (const subjectType of ['FEEDBACK', 'DOCUMENT', 'anything']) {
    assert.equal(reviewDecisionInputSchema.safeParse({ ...decision, subjectType }).success, false);
  }
  assert.equal(
    reviewDecisionInputSchema.safeParse({ ...decision, decision: 'RESOLVED' }).success,
    false,
  );
});

test('write contracts reject injected actors, timestamps and identity fields', () => {
  for (const key of [
    'reviewerId',
    'reviewedAt',
    'createdAt',
    'reviewStatus',
    'userId',
    'sessionId',
    'messageId',
  ]) {
    const injected = { [key]: 'untrusted' };
    assert.equal(reviewDecisionInputSchema.safeParse({ ...decision, ...injected }).success, false);
    assert.equal(agentCheckInputSchema.safeParse({ ...check, ...injected }).success, false);
    assert.equal(
      feedbackResolutionInputSchema.safeParse({ status: 'RESOLVED', note: '[TEST]', ...injected })
        .success,
      false,
    );
  }
});

test('feedback contracts preserve the opt-in pair and forbid expert-facing identity fields', () => {
  assert.equal(reviewFeedbackSchema.safeParse(feedback).success, true);
  assert.equal(
    reviewFeedbackSchema.safeParse({
      ...feedback,
      sharedQuestion: '[TEST] Câu hỏi',
      sharedAnswer: '[TEST] Trả lời',
    }).success,
    true,
  );
  assert.equal(
    reviewFeedbackSchema.safeParse({ ...feedback, sharedQuestion: '[TEST] Câu hỏi' }).success,
    false,
  );
  for (const key of ['userId', 'email', 'displayName', 'sessionId', 'messageId']) {
    assert.equal(reviewFeedbackSchema.safeParse({ ...feedback, [key]: 'private' }).success, false);
  }
});

test('resolved feedback requires its timestamp and a meaningful action note', () => {
  assert.equal(reviewFeedbackSchema.safeParse({ ...feedback, status: 'RESOLVED' }).success, false);
  assert.equal(
    reviewFeedbackSchema.safeParse({ ...feedback, resolvedAt: feedback.createdAt }).success,
    false,
  );
  assert.equal(
    reviewFeedbackSchema.safeParse({
      ...feedback,
      status: 'RESOLVED',
      resolvedAt: feedback.createdAt,
    }).success,
    true,
  );
  assert.equal(
    feedbackResolutionInputSchema.safeParse({ status: 'RESOLVED', note: ' \n ' }).success,
    false,
  );
  for (const note of ['\u00a0\u2003\uFEFF', 'bad\0text', 'x'.repeat(3001)]) {
    assert.equal(
      feedbackResolutionInputSchema.safeParse({ status: 'RESOLVED', note }).success,
      false,
    );
  }
  assert.equal(
    feedbackResolutionInputSchema.safeParse({ status: 'OPEN', note: 'Reopen' }).success,
    false,
  );
  assert.equal(
    feedbackResolutionInputSchema.parse({ status: 'RESOLVED', note: '  Đã đối chiếu nguồn  ' })
      .note,
    'Đã đối chiếu nguồn',
  );
});

test('manual checks normalize input, allow a missing-source failure and keep all three error categories', () => {
  const normalized = agentCheckInputSchema.parse({ ...check, question: '  [TEST] Câu hỏi  ' });
  assert.equal(normalized.question, '[TEST] Câu hỏi');
  assert.equal(normalized.note, '');
  assert.equal(normalized.errorCategory, null);
  for (const errorCategory of ['CONTENT', 'RULE', 'RESPONSE']) {
    assert.equal(
      agentCheckInputSchema.safeParse({ ...check, references: [], verdict: 'FAIL', errorCategory })
        .success,
      true,
    );
  }
  assert.equal(agentCheckInputSchema.safeParse({ ...check, verdict: 'APPROVED' }).success, false);
  assert.equal(agentCheckInputSchema.safeParse({ ...check, errorCategory: 'USER' }).success, false);
});

test('manual-check references reject unsafe, relative and credential-bearing URLs and oversized inputs', () => {
  for (const url of [
    'javascript:alert(1)',
    'file:///private',
    '/relative',
    '//example.invalid',
    'https://user:secret@example.invalid',
  ]) {
    assert.equal(
      agentCheckInputSchema.safeParse({ ...check, references: [{ name: '[TEST]', url }] }).success,
      false,
    );
  }
  for (const patch of [
    { question: ' ' },
    { answer: '' },
    { question: 'x'.repeat(4001) },
    { answer: 'x'.repeat(12001) },
    { references: Array(21).fill(check.references[0]) },
    { note: 'x'.repeat(3001) },
  ]) {
    assert.equal(agentCheckInputSchema.safeParse({ ...check, ...patch }).success, false);
  }
});
