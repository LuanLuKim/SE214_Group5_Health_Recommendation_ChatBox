package chat.api;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * M4 → M2: answer feedback for the UC-17 "phản hồi AI" queue, read only.
 *
 * <p>Anonymous by construction: no user, session or message id, and no conversation history. The question
 * and answer are present only when the user chose to share them (both or neither). Email addresses and
 * phone numbers in the note, question and answer are masked before they leave this module.
 *
 * <p>Marking feedback {@code RESOLVED} and recording the action in {@code knowledge.review_events}
 * ({@code subject_type = 'FEEDBACK'}) belong to the review queue (M2), using the separate
 * {@link AnonymousFeedbackResolution} write bridge, not this read-only interface. Registered only
 * with {@code DATA_MODE=postgres}.
 */
public interface AnonymousFeedbackQuery {
  int MAX_PAGE_SIZE = 100;

  /**
   * Feedback matching every filter that is set, newest first, at most {@code limit} (1–{@link #MAX_PAGE_SIZE})
   * from {@code offset}; {@code total} counts all matches.
   */
  FeedbackPage page(FeedbackFilter filter, int limit, long offset);

  enum Status {
    OPEN,
    RESOLVED
  }

  /**
   * Filters, each optional. {@code reason} is matched whole (trimmed, empty when unused); {@code from} is
   * inclusive and {@code to} exclusive on the time the feedback was sent.
   */
  record FeedbackFilter(String reason, Instant from, Instant to, Status status) {
    public FeedbackFilter {
      reason = reason == null ? "" : reason.trim();
    }

    public static FeedbackFilter all() {
      return new FeedbackFilter("", null, null, null);
    }
  }

  /** {@code createdAt} and {@code resolvedAt} are ISO-8601 instants; {@code resolvedAt} is null while OPEN. */
  record AnonymousFeedback(
      UUID id,
      String reason,
      String note,
      String sharedQuestion,
      String sharedAnswer,
      Status status,
      String createdAt,
      String resolvedAt) {}

  record FeedbackPage(List<AnonymousFeedback> items, long total) {}
}
