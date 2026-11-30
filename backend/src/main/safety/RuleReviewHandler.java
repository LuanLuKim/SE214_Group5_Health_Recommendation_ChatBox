package safety;

import knowledge.review.ReviewDecision;
import knowledge.review.ReviewSubjectHandler;
import knowledge.review.ReviewSubjectType;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import shared.web.ApiException;

/** Applies decisions from the authorized shared UC-17 queue to M1 rules. */
public class RuleReviewHandler implements ReviewSubjectHandler {
  private final RuleRepository repository;

  RuleReviewHandler(RuleRepository repository) {
    this.repository = repository;
  }

  @Override
  public ReviewSubjectType subjectType() {
    return ReviewSubjectType.RULE;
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
      throw ApiException.invalid("INVALID_RULE_REVIEW", "Quyết định duyệt quy tắc không hợp lệ.");
    }
    boolean approved = decision.outcome() == ReviewDecision.Outcome.APPROVED;
    if (!approved && (decision.note() == null || decision.note().isBlank())) {
      throw ApiException.invalid("RULE_REVIEW_NOTE_REQUIRED", "Cần ghi lý do trả lại quy tắc.");
    }

    SafetyRule rule = repository.lockPendingReview(decision.subjectId()).orElseThrow(
        () -> ApiException.notFound("Không tìm thấy quy tắc đang chờ duyệt."));
    if (approved) {
      // Verify the stored draft still satisfies authoring constraints before it can be activated.
      new RuleDraftInput(
          rule.name(), rule.conditions(), rule.requiredFields(), rule.careLevel(),
          rule.specialtyIds(), rule.sourceName(), rule.sourceUrl()).validated();
    }

    repository.applyReview(decision.subjectId(), approved);
  }
}