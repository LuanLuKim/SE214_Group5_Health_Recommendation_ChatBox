package safety;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import safety.api.CareLevel;
import shared.domain.ReviewStatus;
import support.TestDatabase;

/** Synthetic catalog changes across deployments, using the same transaction boundary as startup. */
class RuleCatalogSyncTest {
  private static final RuleDraftInput FIRST = RuleDraftServiceTest.DRAFT;
  private static final RuleDraftInput NEXT = new RuleDraftInput(
      FIRST.name(), new RuleDraftInput.Conditions(List.of("cough"), List.of()),
      List.of("onset"), CareLevel.ROUTINE_CONSULT, List.of("synthetic"),
      "[TEST] revised", "https://example.invalid/revised");

  private JdbcClient jdbc;
  private RuleRepository rules;
  private InitialRuleImport importer;
  private TransactionTemplate transaction;

  @BeforeEach
  void setup() {
    var db = TestDatabase.fresh();
    transaction = new TransactionTemplate(new DataSourceTransactionManager(db));
    jdbc = JdbcClient.create(db);
    var json = new ObjectMapper();
    rules = new RuleRepository(jdbc, json);
    importer = new InitialRuleImport(rules, new RuleDraftService(rules), json);
  }

  private void sync(RuleDraftInput... inputs) {
    transaction.executeWithoutResult(status -> importer.synchronize(inputs));
  }

  @Test
  void changedTitleAndConditionsDoNotCreateADuplicateOrOverwriteAnExistingSubmission() {
    var old = new RuleDraftInput("Sốt kéo dài nhiều ngày", FIRST.conditions(), FIRST.requiredFields(),
        FIRST.careLevel(), FIRST.specialtyIds(), FIRST.sourceName(), FIRST.sourceUrl());
    var revised = new RuleDraftInput("Người lớn còn sốt sau ba ngày", NEXT.conditions(), NEXT.requiredFields(),
        NEXT.careLevel(), NEXT.specialtyIds(), NEXT.sourceName(), NEXT.sourceUrl());
    sync(old);
    var before = rules.list();
    sync(revised);
    sync(revised);
    assertThat(rules.list()).isEqualTo(before);
  }

  @Test
  void newCatalogRevisesPendingContentOnceWithoutChangingIdentity() {
    sync(FIRST);
    var old = rules.list().getFirst();
    sync(NEXT);
    var updated = rules.get(UUID.fromString(old.id())).orElseThrow();
    assertThat(updated.createdAt()).isEqualTo(old.createdAt());
    assertThat(updated.reviewStatus()).isEqualTo(ReviewStatus.PENDING_REVIEW);
    assertThat(updated.conditions()).isEqualTo(NEXT.conditions());
    assertThat(updated.requiredFields()).isEqualTo(NEXT.requiredFields());
    assertThat(updated.specialtyIds()).isEqualTo(NEXT.specialtyIds());
    assertThat(updated.careLevel()).isEqualTo(NEXT.careLevel());
    assertThat(updated.sourceName()).isEqualTo(NEXT.sourceName());
    assertThat(updated.sourceUrl()).isEqualTo(NEXT.sourceUrl());
    sync(NEXT);
    assertThat(rules.list()).containsExactly(updated);
    assertThat(rules.listEvaluable()).isEmpty();
  }

  @Test
  void manualChangesAndDecisionsArePreservedEvenIfTheCatalogChanges() {
    sync(FIRST);
    for (String status : List.of("DRAFT", "RETURNED", "RETIRED", "APPROVED", "PENDING_REVIEW")) {
      jdbc.sql("""
          UPDATE safety.rules SET review_status = ?, is_active = ?,
                 source_verified_at = CASE WHEN ? THEN now() ELSE NULL END
          """).params(status, status.equals("APPROVED"), status.equals("APPROVED")).update();
      if (status.equals("PENDING_REVIEW")) {
        jdbc.sql("UPDATE safety.rules SET source_name = '[TEST] manual edit'").update();
      }
      var before = rules.list();
      sync(NEXT);
      assertThat(rules.list()).isEqualTo(before);
    }
  }

  @Test
  void conflictingLegacySourcesAndAmbiguousNamesAreLeftForReview() {
    var service = new RuleDraftService(rules);
    var original = service.create(FIRST);
    service.submit(UUID.fromString(original.id()));
    var before = rules.list();
    sync(NEXT);
    assertThat(rules.list()).isEqualTo(before);
    assertThat(jdbc.sql("SELECT count(*) FROM safety.rule_imports").query(Integer.class).single()).isZero();
    service.create(FIRST);
    sync(FIRST);
    assertThat(rules.list()).hasSize(2);
    assertThat(jdbc.sql("SELECT count(*) FROM safety.rule_imports").query(Integer.class).single()).isZero();
  }

  @Test
  void duplicateNamesRollBackAnEarlierUpdateAndItsTrackingRecord() {
    sync(FIRST);
    var before = rules.list();
    assertThatThrownBy(() -> sync(NEXT, NEXT)).isInstanceOf(IllegalStateException.class);
    assertThat(rules.list()).isEqualTo(before);
    sync(NEXT);
    assertThat(rules.list().getFirst().conditions()).isEqualTo(NEXT.conditions());
  }
}
