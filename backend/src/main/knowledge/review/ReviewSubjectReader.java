package knowledge.review;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import knowledge.review.ReviewContracts.ContentType;

/** Read extension owned by each module; the existing write handler contract is unchanged. */
public interface ReviewSubjectReader {
  ContentType subjectType();
  long pendingCount();

  /** Sorted by sortAt descending, then UUID text ascending; bounded batches for the shared queue. */
  List<Candidate> pending(int limit, long offset);

  /** All states, to distinguish missing from already decided. lock requires the queue transaction. */
  Optional<ReviewSnapshot> find(UUID id, boolean lock);

  record Candidate(ContentType subjectType, UUID id, Instant sortAt) {}
}
