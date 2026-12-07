import { z } from 'zod';
import type { ArticleDraft, SafetyRule, TemplateDraft } from './index.js';

// UC-17: review, feedback and agent-check routes.
export const reviewContentTypeSchema = z.enum(['ARTICLE', 'TEMPLATE', 'RULE', 'CHUNK']);
export type ReviewContentType = z.infer<typeof reviewContentTypeSchema>;
export const reviewOutcomeSchema = z.enum(['APPROVED', 'RETURNED']);
export type ReviewOutcome = z.infer<typeof reviewOutcomeSchema>;
const reviewVersionSchema = z.string().regex(/^[0-9a-f]{64}$/);

export interface ReviewQueueQuery {
  subjectType?: ReviewContentType;
  limit?: number;
  offset?: number;
}

export interface ReviewQueueItem {
  id: string;
  subjectType: ReviewContentType;
  title: string;
  reviewStatus: 'PENDING_REVIEW';
  sourceName: string;
  sourceUrl: string;
  submittedAt: string | null;
  submittedBy: string | null;
  updatedAt: string;
  version: string;
  isSynthetic: boolean;
}

export interface ChunkReviewContent {
  id: string;
  articleId: string;
  articleTitle: string;
  articleReviewStatus: 'DRAFT' | 'PENDING_REVIEW' | 'APPROVED' | 'RETURNED';
  chunkKey: string;
  heading: string | null;
  headingPath: string[];
  text: string;
  originalText: string | null;
  language: string;
  scopeTags: string[];
  ruleTags: string[];
  translationStatus: 'pending' | 'auto_verified' | 'flagged' | 'reviewer_corrected' | null;
  sourceUrl: string;
  fetchedAt: string;
}

export type ReviewDetail = {
  item: ReviewQueueItem;
} & (
  | { subjectType: 'ARTICLE'; content: ArticleDraft }
  | { subjectType: 'TEMPLATE'; content: TemplateDraft }
  | { subjectType: 'RULE'; content: SafetyRule }
  | { subjectType: 'CHUNK'; content: ChunkReviewContent }
);

export const reviewDecisionInputSchema = z
  .strictObject({
    subjectType: reviewContentTypeSchema,
    decision: reviewOutcomeSchema,
    version: reviewVersionSchema,
    note: z.string().trim().max(3000).default(''),
  })
  .superRefine((value, context) => {
    if (value.note.includes('\0')) {
      context.addIssue({ code: 'custom', path: ['note'], message: 'Ghi chú không được chứa NUL.' });
    }
    if (value.decision === 'RETURNED' && !value.note) {
      context.addIssue({ code: 'custom', path: ['note'], message: 'Cần ghi lý do trả lại.' });
    }
  });
export type ReviewDecisionInput = z.input<typeof reviewDecisionInputSchema>;

export interface ReviewEvent {
  id: string;
  subjectType: ReviewContentType | 'FEEDBACK';
  subjectId: string;
  subjectVersion: string | null;
  reviewerId: string | null;
  decision: ReviewOutcome | 'RESOLVED';
  note: string;
  createdAt: string;
}
export interface ReviewDecisionResult {
  event: ReviewEvent;
  reviewStatus: ReviewOutcome;
}

export const reviewFeedbackStatusSchema = z.enum(['OPEN', 'RESOLVED']);
export type ReviewFeedbackStatus = z.infer<typeof reviewFeedbackStatusSchema>;
export interface ReviewFeedbackQuery {
  reason?: string;
  from?: string;
  to?: string;
  status?: ReviewFeedbackStatus;
  limit?: number;
  offset?: number;
}

// Matches chat.api.AnonymousFeedbackQuery, rather than changing its existing public interface.
export const reviewFeedbackSchema = z
  .strictObject({
    id: z.uuid(),
    reason: z.string(),
    note: z.string(),
    sharedQuestion: z.string().nullable(),
    sharedAnswer: z.string().nullable(),
    status: reviewFeedbackStatusSchema,
    createdAt: z.iso.datetime(),
    resolvedAt: z.iso.datetime().nullable(),
  })
  .superRefine((value, context) => {
    if ((value.sharedQuestion === null) !== (value.sharedAnswer === null)) {
      context.addIssue({
        code: 'custom',
        path: ['sharedQuestion'],
        message: 'Chỉ chia sẻ cả cặp hỏi–đáp hoặc không chia sẻ.',
      });
    }
    if ((value.status === 'RESOLVED') !== (value.resolvedAt !== null)) {
      context.addIssue({
        code: 'custom',
        path: ['resolvedAt'],
        message: 'Thời điểm xử lý phải khớp trạng thái.',
      });
    }
  });
export type ReviewFeedback = z.infer<typeof reviewFeedbackSchema>;
export const feedbackResolutionInputSchema = z.strictObject({
  status: z.literal('RESOLVED'),
  note: z
    .string()
    .trim()
    .min(1)
    .max(3000)
    .refine((note) => !note.includes('\0'), 'Ghi chú không được chứa NUL.'),
});
export type FeedbackResolutionInput = z.infer<typeof feedbackResolutionInputSchema>;
export interface FeedbackResolutionResult {
  feedback: ReviewFeedback;
  event: ReviewEvent;
}

export const agentCheckVerdictSchema = z.enum(['PASS', 'FAIL']);
export type AgentCheckVerdict = z.infer<typeof agentCheckVerdictSchema>;
export const agentCheckErrorCategorySchema = z.enum(['CONTENT', 'RULE', 'RESPONSE']);
export type AgentCheckErrorCategory = z.infer<typeof agentCheckErrorCategorySchema>;
export const agentCheckReferenceSchema = z.strictObject({
  name: z.string().trim().min(1).max(200),
  url: z
    .url()
    .max(2000)
    .refine((value) => {
      if (!URL.canParse(value)) return false;
      const url = new URL(value);
      return (
        (url.protocol === 'http:' || url.protocol === 'https:') && !url.username && !url.password
      );
    }),
});
export type AgentCheckReference = z.infer<typeof agentCheckReferenceSchema>;
export const agentCheckInputSchema = z.strictObject({
  question: z.string().trim().min(1).max(4000),
  answer: z.string().trim().min(1).max(12000),
  references: z.array(agentCheckReferenceSchema).max(20),
  verdict: agentCheckVerdictSchema,
  note: z.string().trim().max(3000).default(''),
  errorCategory: agentCheckErrorCategorySchema.nullable().default(null),
});
export type AgentCheckInput = z.input<typeof agentCheckInputSchema>;
export interface AgentCheck extends z.output<typeof agentCheckInputSchema> {
  id: string;
  reviewerId: string | null;
  reviewedAt: string;
}
export interface AgentCheckQuery {
  verdict?: AgentCheckVerdict;
  errorCategory?: AgentCheckErrorCategory;
  from?: string;
  to?: string;
  limit?: number;
  offset?: number;
}
