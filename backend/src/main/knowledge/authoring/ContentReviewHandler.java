package knowledge.authoring;

import knowledge.chunks.ChunkReviewHandler;
import knowledge.review.ReviewDecision;
import knowledge.review.ReviewSubjectHandler;
import knowledge.review.ReviewSubjectType;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.beans.factory.ObjectProvider;
import shared.web.ApiException;

/** Publish or return an M2 subject only inside the shared queue's event transaction. */
public class ContentReviewHandler implements ReviewSubjectHandler {
  private final ContentReviewRepository repository;
  private final ReviewSubjectType type;
  private final ObjectProvider<ChunkReviewHandler> chunks;

  public ContentReviewHandler(ContentReviewRepository repository, ObjectProvider<ChunkReviewHandler> chunks) {
    this.repository = repository;
    this.type = ReviewSubjectType.valueOf(repository.subjectType().name());
    this.chunks = chunks;
  }

  @Override public ReviewSubjectType subjectType() { return type; }

  @Override @Transactional(propagation = Propagation.MANDATORY)
  public void apply(ReviewDecision decision) {
    if (decision == null || decision.subjectType() != type || decision.subjectId() == null
        || decision.reviewerId() == null || decision.outcome() == null
        || (decision.outcome() == ReviewDecision.Outcome.RETURNED
            && (decision.note() == null || decision.note().isBlank()))) {
      throw ApiException.invalid("INVALID_REVIEW_DECISION", "Quyết định duyệt không hợp lệ.");
    }
    var snapshot = repository.find(decision.subjectId(), true).filter(knowledge.review.ReviewSnapshot::pending)
        .orElseThrow(() -> ApiException.notFound("Không tìm thấy nội dung đang chờ duyệt."));
    boolean approved = decision.outcome() == ReviewDecision.Outcome.APPROVED;
    if (approved) {
      if (type == ReviewSubjectType.ARTICLE) {
        ((ArticleDraft) snapshot.content()).input().validated();
      } else {
        ((TemplateDraft) snapshot.content()).input().validated();
      }
    }
    repository.apply(decision);
    // The registered CHUNK handler keeps article/chunk eligibility in the same audit transaction.
    if (type == ReviewSubjectType.ARTICLE) {
      chunks.ifAvailable(handler -> handler.articleReviewed(decision.subjectId()));
    }
  }
}
