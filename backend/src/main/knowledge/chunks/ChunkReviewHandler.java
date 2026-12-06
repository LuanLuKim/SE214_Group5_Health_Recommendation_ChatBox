package knowledge.chunks;

import java.util.List;
import java.util.UUID;
import knowledge.review.ReviewDecision;
import knowledge.review.ReviewItem;
import knowledge.review.ReviewSubjectHandler;
import knowledge.review.ReviewSubjectType;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import shared.web.ApiException;

/**
 * UC-17 part M1: applies decisions from the authorized shared queue to M7 chunks. Not a Spring bean
 * until the knowledge.chunks migration (V025, M2) is on main; see safety/README.md.
 */
public class ChunkReviewHandler implements ReviewSubjectHandler {
  private final ChunkReviewRepository repository;

  ChunkReviewHandler(ChunkReviewRepository repository) {
    this.repository = repository;
  }

  @Override
  public ReviewSubjectType subjectType() {
    return ReviewSubjectType.CHUNK;
  }

  /** Chunks keep no author and no submission time; see {@link ChunkReviewRepository#listReviewable}. */
  @Override
  public List<ReviewItem> pending() {
    return repository.listReviewable();
  }

  /** The queue must authorize the reviewer and insert its review event in this transaction. */
  @Override
  @Transactional(propagation = Propagation.MANDATORY)
  public void apply(ReviewDecision decision) {
    if (decision == null
        || decision.subjectType() != subjectType()
        || decision.subjectId() == null
        || decision.reviewerId() == null
        || decision.outcome() == null) {
      throw ApiException.invalid("INVALID_CHUNK_REVIEW", "Quyết định duyệt đoạn tài liệu không hợp lệ.");
    }
    boolean approved = decision.outcome() == ReviewDecision.Outcome.APPROVED;
    if (!approved && (decision.note() == null || decision.note().isBlank())) {
      throw ApiException.invalid("CHUNK_REVIEW_NOTE_REQUIRED", "Cần ghi lý do trả lại đoạn tài liệu.");
    }
    if (!repository.lockReviewable(decision.subjectId())) {
      throw ApiException.notFound("Không tìm thấy đoạn tài liệu đang chờ duyệt.");
    }
    repository.applyReview(decision.subjectId(), approved);
  }

  /**
   * The owner of ARTICLE decisions (M2) calls this after changing an article, in the same transaction.
   * It makes the order of the two decisions irrelevant: chunks approved before their article are
   * switched on here, and all chunks are switched off when the article is no longer published.
   */
  @Transactional(propagation = Propagation.MANDATORY)
  public void articleReviewed(UUID articleId) {
    repository.refreshEligibility(articleId);
  }
}
