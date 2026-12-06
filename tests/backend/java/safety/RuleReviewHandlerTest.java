package safety;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static knowledge.review.ReviewDecision.Outcome.APPROVED;
import static knowledge.review.ReviewDecision.Outcome.RETURNED;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;
import java.util.UUID;
import javax.sql.DataSource;
import knowledge.review.ReviewDecision;
import knowledge.review.ReviewItem;
import knowledge.review.ReviewSubjectType;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.support.JdbcTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import safety.api.CareLevel;
import shared.domain.ReviewStatus;
import shared.web.ApiException;
import support.TestDatabase;

class RuleReviewHandlerTest {
  private final UUID reviewer = UUID.randomUUID();
  private JdbcClient jdbc;
  private TransactionTemplate transaction;
  private RuleRepository repository;
  private RuleReviewHandler handler;

  @BeforeEach
  void setUp() {
    DataSource dataSource = TestDatabase.fresh();
    jdbc = JdbcClient.create(dataSource);
    transaction = new TransactionTemplate(new JdbcTransactionManager(dataSource));
    repository = new RuleRepository(jdbc, new ObjectMapper());
    handler = new RuleReviewHandler(repository);
  }

  @Test
  void approvingPendingRuleMakesItEvaluableAndCannotBeReplayed() {
    UUID id = pendingRule();
    assertThat(handler.subjectType()).isEqualTo(ReviewSubjectType.RULE);
    assertThat(repository.listEvaluable()).isEmpty();

    apply(id, APPROVED, null);

    assertThat(repository.get(id).orElseThrow().reviewStatus()).isEqualTo(ReviewStatus.APPROVED);
    assertThat(repository.listEvaluable()).singleElement().satisfies(rule -> {
      assertThat(rule.id()).isEqualTo(id.toString());
      assertThat(rule.source().verifiedAt()).isNotBlank();
    });
    assertThatThrownBy(() -> apply(id, RETURNED, "Duplicate decision"))
        .isInstanceOf(ApiException.class);
    assertThat(repository.listEvaluable()).hasSize(1);
  }

  @Test
  void returningRequiresNoteAndKeepsRuleOutOfEvaluator() {
    UUID id = pendingRule();
    assertThatThrownBy(() -> apply(id, RETURNED, " "))
        .isInstanceOfSatisfying(ApiException.class,
            error -> assertThat(error.code()).isEqualTo("RULE_REVIEW_NOTE_REQUIRED"));
    assertThat(repository.get(id).orElseThrow().reviewStatus())
        .isEqualTo(ReviewStatus.PENDING_REVIEW);

    apply(id, RETURNED, "Review the source again.");

    assertThat(repository.get(id).orElseThrow().reviewStatus()).isEqualTo(ReviewStatus.RETURNED);
    assertThat(repository.listEvaluable()).isEmpty();
  }

  @Test
  void invalidOrSyntheticRuleCannotBeActivated() {
    UUID invalid = pendingRule();
    jdbc.sql("UPDATE safety.rules SET source_url = 'file:///invalid' WHERE id = ?")
        .param(invalid).update();
    UUID synthetic = pendingRule();
    jdbc.sql("UPDATE safety.rules SET is_synthetic = true WHERE id = ?")
        .param(synthetic).update();

    assertThatThrownBy(() -> apply(invalid, APPROVED, null)).isInstanceOf(ApiException.class);
    assertThatThrownBy(() -> apply(synthetic, APPROVED, null)).isInstanceOf(ApiException.class);
    assertThat(repository.listEvaluable()).isEmpty();
  }

  @ParameterizedTest
  @ValueSource(strings = {"DRAFT", "RETURNED", "RETIRED"})
  void ruleThatIsNotPendingCannotBeActivated(String status) {
    UUID id = pendingRule();
    jdbc.sql("UPDATE safety.rules SET review_status = ? WHERE id = ?").params(status, id).update();

    assertThatThrownBy(() -> apply(id, APPROVED, null))
        .isInstanceOfSatisfying(ApiException.class,
            error -> assertThat(error.code()).isEqualTo("NOT_FOUND"));
    assertThat(repository.get(id).orElseThrow().reviewStatus()).isEqualTo(ReviewStatus.valueOf(status));
    assertThat(repository.listEvaluable()).isEmpty();
  }

  @Test
  void pendingListsExactlyTheRulesTheQueueCanDecide() {
    UUID pending = pendingRule();
    UUID older = pendingRule();
    jdbc.sql("UPDATE safety.rules SET updated_at = now() - interval '1 day' WHERE id = ?").param(older).update();
    UUID synthetic = pendingRule();
    jdbc.sql("UPDATE safety.rules SET is_synthetic = true WHERE id = ?").param(synthetic).update();
    UUID draft = pendingRule();
    jdbc.sql("UPDATE safety.rules SET review_status = 'DRAFT' WHERE id = ?").param(draft).update();

    assertThat(handler.pending()).extracting(ReviewItem::subjectId).containsExactly(older, pending);
    ReviewItem item = handler.pending().getLast();
    assertThat(item.subjectType()).isEqualTo(ReviewSubjectType.RULE);
    assertThat(item.title()).isEqualTo("[TEST] Review fixture");
    assertThat(item.summary()).isEqualTo("INSUFFICIENT_INFO · tất cả: chest_pain");
    assertThat(item.authorId()).isNull();
    assertThat(item.sourceName()).isEqualTo("Fixture source");
    assertThat(item.sourceUrl()).isEqualTo("https://example.invalid/fixture");
    assertThat(item.submittedAt()).isEqualTo(repository.get(pending).orElseThrow().updatedAt());
    assertThat(item.status()).isEqualTo(ReviewStatus.PENDING_REVIEW);
    assertThat(item.flags()).isEmpty();

    apply(pending, APPROVED, null);
    apply(older, RETURNED, "Review the source again.");
    assertThat(handler.pending()).isEmpty();
  }

  @Test
  void ruleChangeRollsBackWithTheQueueTransaction() {
    UUID id = pendingRule();
    transaction.executeWithoutResult(status -> {
      handler.apply(new ReviewDecision(ReviewSubjectType.RULE, id, reviewer, APPROVED, null));
      assertThat(repository.listEvaluable()).hasSize(1);
      status.setRollbackOnly();
    });
    assertThat(repository.get(id).orElseThrow().reviewStatus())
        .isEqualTo(ReviewStatus.PENDING_REVIEW);
    assertThat(repository.listEvaluable()).isEmpty();
  }

  private UUID pendingRule() {
    RuleDraftService drafts = new RuleDraftService(repository);
    UUID id = UUID.fromString(drafts.create(new RuleDraftInput(
        "[TEST] Review fixture",
        new RuleDraftInput.Conditions(List.of("chest_pain"), List.of()),
        List.of(), CareLevel.INSUFFICIENT_INFO, List.of(),
        "Fixture source", "https://example.invalid/fixture")).id());
    drafts.submit(id).orElseThrow();
    return id;
  }

  private void apply(UUID id, ReviewDecision.Outcome outcome, String note) {
    transaction.executeWithoutResult(status ->
        handler.apply(new ReviewDecision(ReviewSubjectType.RULE, id, reviewer, outcome, note)));
  }
}