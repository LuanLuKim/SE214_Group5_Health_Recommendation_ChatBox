package knowledge.review;

import java.util.List;
import java.util.UUID;
import shared.domain.ReviewStatus;

/**
 * One subject waiting in the shared UC-17 queue, as its owning module describes it, so the queue (M2)
 * never reads another module's tables. Timestamps are ISO-8601 instants.
 *
 * @param title name of the rule, or the heading path of a chunk
 * @param summary short plain text for the list; may be empty
 * @param authorId the account that wrote the subject; null when the owner keeps no author
 * @param submittedAt when the subject entered review; null when the owner keeps no such time
 * @param flags warnings shown to the reviewer, never applied automatically (for a chunk: its scope tags,
 *     e.g. {@code emergency}, {@code stale_source}, {@code foreign_service}, and {@code translation_flagged}
 *     or {@code translation_pending} when its translation cannot be switched on)
 */
public record ReviewItem(
    ReviewSubjectType subjectType,
    UUID subjectId,
    String title,
    String summary,
    UUID authorId,
    String sourceName,
    String sourceUrl,
    String submittedAt,
    ReviewStatus status,
    List<String> flags) {

  public ReviewItem {
    flags = flags == null ? List.of() : List.copyOf(flags);
  }
}
