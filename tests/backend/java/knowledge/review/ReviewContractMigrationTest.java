package knowledge.review;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.sql.Connection;
import java.sql.Statement;
import java.util.List;
import java.util.UUID;
import javax.sql.DataSource;
import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.MigrationVersion;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import support.TestDatabase;

class ReviewContractMigrationTest {
  @Test
  void upgradingFromV024PreservesExistingEventsAndDoesNotCreateEvaluationFixtures() throws Exception {
    String name = "review_" + UUID.randomUUID().toString().replace("-", "");
    try (Connection connection = TestDatabase.server().getPostgresDatabase().getConnection();
        Statement statement = connection.createStatement()) {
      statement.execute("CREATE DATABASE " + name);
    }
    DataSource dataSource = TestDatabase.server().getDatabase("postgres", name);
    String location = "filesystem:" + TestDatabase.DATABASE_DIR.resolve("migrations");
    Flyway.configure().dataSource(dataSource).locations(location).target("24").load().migrate();
    JdbcTemplate db = new JdbcTemplate(dataSource);
    UUID reviewer = reviewer(db);
    UUID event = UUID.randomUUID();
    db.update("""
        INSERT INTO knowledge.review_events
          (id, subject_type, subject_id, reviewer_id, decision, note)
        VALUES (?, 'ARTICLE', ?, ?, 'APPROVED', '[TEST] Existing decision')
        """, event, UUID.randomUUID(), reviewer);

    Flyway migrations = Flyway.configure().dataSource(dataSource).locations(location).load();
    migrations.migrate();
    migrations.validate();

    assertThat(db.queryForMap("SELECT * FROM knowledge.review_events WHERE id = ?", event))
        .containsEntry("reviewer_id", reviewer)
        .containsEntry("decision", "APPROVED")
        .containsEntry("note", "[TEST] Existing decision")
        .containsEntry("subject_version", null);
    assertThat(db.queryForObject("SELECT count(*) FROM knowledge.agent_checks", Integer.class)).isZero();
    assertThat(migrations.info().applied())
        .anySatisfy(migration -> assertThat(migration.getVersion()).isEqualTo(MigrationVersion.fromVersion("24.1")));
    db.update("UPDATE knowledge.review_events SET subject_version = ? WHERE id = ?", "a".repeat(64), event);
    assertThatThrownBy(() -> db.update(
        "UPDATE knowledge.review_events SET subject_version = ? WHERE id = ?", "not-a-version", event))
        .isInstanceOf(DataIntegrityViolationException.class);
  }

  @Test
  void manualChecksRequireEvidenceFieldsAndValidClassificationWithoutPrivateChatLinks() {
    JdbcTemplate db = new JdbcTemplate(TestDatabase.fresh());
    UUID id = insertCheck(db, reviewer(db));
    assertThat(db.queryForMap("SELECT * FROM knowledge.agent_checks WHERE id = ?", id))
        .containsEntry("verdict", "FAIL")
        .containsEntry("error_category", "RESPONSE")
        .containsEntry("question", "[TEST] Synthetic question");
    assertThat(db.queryForObject("SELECT reviewed_at IS NOT NULL FROM knowledge.agent_checks WHERE id = ?", Boolean.class, id)).isTrue();

    for (String assignment : List.of(
        "question = '   '", "answer = ''", "verdict = 'APPROVED'", "error_category = 'USER'",
        "reference_sources = '{}'::jsonb", "reference_sources = 'null'::jsonb",
        "reference_sources = NULL", "note = repeat('x', 3001)",
        "question = repeat('x', 4001)", "answer = repeat('x', 12001)",
        "reference_sources = (SELECT jsonb_agg('{}'::jsonb) FROM generate_series(1,21))")) {
      assertThatThrownBy(() -> db.update("UPDATE knowledge.agent_checks SET " + assignment + " WHERE id = ?", id))
          .isInstanceOf(DataIntegrityViolationException.class);
    }
    assertThatThrownBy(() -> db.update("UPDATE knowledge.agent_checks SET reviewer_id = ? WHERE id = ?", UUID.randomUUID(), id))
        .isInstanceOf(DataIntegrityViolationException.class);
    assertThat(db.queryForList("""
        SELECT column_name FROM information_schema.columns
        WHERE table_schema = 'knowledge' AND table_name = 'agent_checks'
        """, String.class)).doesNotContain("user_id", "session_id", "message_id");
    // Missing references are legitimate evidence of a missing-source failure, not invented sources.
    assertThat(db.queryForObject("SELECT reference_sources::text FROM knowledge.agent_checks WHERE id = ?", String.class, id)).isEqualTo("[]");
  }

  @Test
  void deletingTheReviewerKeepsTheManualCheckAndItsRecordedTime() {
    JdbcTemplate db = new JdbcTemplate(TestDatabase.fresh());
    UUID reviewer = reviewer(db);
    UUID id = insertCheck(db, reviewer);
    Object timestamp = db.queryForObject("SELECT reviewed_at FROM knowledge.agent_checks WHERE id = ?", Object.class, id);
    db.update("DELETE FROM accounts.users WHERE id = ?", reviewer);

    assertThat(db.queryForMap("SELECT * FROM knowledge.agent_checks WHERE id = ?", id))
        .containsEntry("reviewer_id", null)
        .containsEntry("reviewed_at", timestamp)
        .containsEntry("answer", "[TEST] Synthetic answer");
  }

  private static UUID reviewer(JdbcTemplate db) {
    UUID reviewer = UUID.randomUUID();
    db.update("INSERT INTO accounts.users (id, email, display_name, is_synthetic) VALUES (?, ?, '[TEST] Reviewer', true)",
        reviewer, reviewer + "@example.invalid");
    return reviewer;
  }

  private static UUID insertCheck(JdbcTemplate db, UUID reviewer) {
    UUID id = UUID.randomUUID();
    db.update("""
        INSERT INTO knowledge.agent_checks
          (id, question, answer, reference_sources, verdict, error_category, reviewer_id)
        VALUES (?, '[TEST] Synthetic question', '[TEST] Synthetic answer', '[]'::jsonb, 'FAIL', 'RESPONSE', ?)
        """, id, reviewer);
    return id;
  }
}
