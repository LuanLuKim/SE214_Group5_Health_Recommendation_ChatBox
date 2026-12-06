package knowledge.chunks;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.sql.Connection;
import java.sql.Statement;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import javax.sql.DataSource;
import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.MigrationInfo;
import org.flywaydb.core.api.MigrationVersion;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.dao.DataAccessException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import support.TestDatabase;

/** V025 on clean databases and upgrades with existing review data; no proposed/test-only schema. */
class KnowledgeChunksMigrationTest {
  @ParameterizedTest
  @ValueSource(strings = {"24", "24.1"})
  void upgradesPreserveArticlesAndEveryExistingReviewType(String previousVersion) throws Exception {
    String name = "chunks_" + UUID.randomUUID().toString().replace("-", "");
    try (Connection connection = TestDatabase.server().getPostgresDatabase().getConnection();
        Statement statement = connection.createStatement()) {
      statement.execute("CREATE DATABASE " + name);
    }
    DataSource dataSource = TestDatabase.server().getDatabase("postgres", name);
    String location = "filesystem:" + TestDatabase.DATABASE_DIR.resolve("migrations");
    Flyway.configure().dataSource(dataSource).locations(location).target(previousVersion).load().migrate();
    JdbcTemplate db = new JdbcTemplate(dataSource);
    UUID article = article(db);
    UUID reviewer = reviewer(db);
    for (String type : List.of("ARTICLE", "TEMPLATE", "RULE", "FEEDBACK")) {
      event(db, type, article, reviewer);
    }
    if (previousVersion.equals("24.1")) {
      db.update("UPDATE knowledge.review_events SET subject_version = ?", "a".repeat(64));
    }
    var oldEvents = db.queryForList("SELECT id, subject_type, subject_id, reviewer_id, decision, note, created_at "
        + "FROM knowledge.review_events ORDER BY id");
    var oldArticle = db.queryForMap("SELECT * FROM knowledge.articles WHERE id = ?", article);
    assertThat(db.queryForObject("SELECT to_regclass('knowledge.chunks')", String.class)).isNull();
    assertThatThrownBy(() -> event(db, "CHUNK", article, reviewer))
        .isInstanceOf(DataIntegrityViolationException.class);

    Flyway migrations = Flyway.configure().dataSource(dataSource).locations(location).load();
    migrations.migrate();
    migrations.validate();

    assertThat(db.queryForList("SELECT id, subject_type, subject_id, reviewer_id, decision, note, created_at "
        + "FROM knowledge.review_events ORDER BY id")).isEqualTo(oldEvents);
    assertThat(db.queryForMap("SELECT * FROM knowledge.articles WHERE id = ?", article)).isEqualTo(oldArticle);
    if (previousVersion.equals("24.1")) {
      assertThat(db.queryForList("SELECT subject_version FROM knowledge.review_events", String.class))
          .containsOnly("a".repeat(64));
    } else {
      assertThat(db.queryForList("SELECT subject_version FROM knowledge.review_events", String.class))
          .containsOnly((String) null);
    }
    assertThat(db.queryForObject("SELECT count(*) FROM knowledge.chunks", Integer.class)).isZero();
    event(db, "CHUNK", article, reviewer);
    assertThat(migrations.info().applied()).extracting(MigrationInfo::getVersion).containsSubsequence(
        MigrationVersion.fromVersion("24"), MigrationVersion.fromVersion("24.1"), MigrationVersion.fromVersion("25"));
    assertThat(migrations.migrate().migrationsExecuted).isZero();
  }

  @Test
  void cleanDatabaseKeepsNewChunksDraftAndOutsideRagWithTheirSourceMetadata() {
    JdbcTemplate db = new JdbcTemplate(TestDatabase.fresh());
    UUID chunk = chunk(db, article(db));

    assertThat(db.queryForMap("SELECT review_status, rag_eligible, translation_status, original_text, "
        + "translation_model, word_count, source_url FROM knowledge.chunks WHERE id = ?", chunk))
        .containsEntry("review_status", "DRAFT").containsEntry("rag_eligible", false)
        .containsEntry("translation_status", null).containsEntry("original_text", null)
        .containsEntry("translation_model", null).containsEntry("word_count", 0)
        .containsEntry("source_url", "https://example.invalid/uc17-chunks");
    assertThat(db.queryForObject("SELECT fetched_at FROM knowledge.chunks WHERE id = ?", OffsetDateTime.class, chunk))
        .isEqualTo(OffsetDateTime.parse("2026-11-03T08:17:52.274596Z"));
    assertThat(db.queryForObject("SELECT cardinality(heading_path) + cardinality(scope_tags) "
        + "+ cardinality(rule_tags) FROM knowledge.chunks WHERE id = ?", Integer.class, chunk)).isZero();
    assertThat(db.queryForObject("SELECT count(*) FROM knowledge.agent_checks", Integer.class)).isZero();
  }

  @Test
  void rejectsUnknownStatesAndNeverAllowsEligibilityWithoutApproval() {
    JdbcTemplate db = new JdbcTemplate(TestDatabase.fresh());
    UUID chunk = chunk(db, article(db));
    for (String state : List.of("DRAFT", "PENDING_REVIEW", "RETURNED", "RETIRED")) {
      db.update("UPDATE knowledge.chunks SET review_status = ? WHERE id = ?", state, chunk);
      assertThatThrownBy(() -> db.update("UPDATE knowledge.chunks SET rag_eligible = true WHERE id = ?", chunk))
          .isInstanceOf(DataIntegrityViolationException.class);
    }
    for (String translation : List.of("pending", "auto_verified", "flagged", "reviewer_corrected")) {
      db.update("UPDATE knowledge.chunks SET translation_status = ? WHERE id = ?", translation, chunk);
    }
    db.update("UPDATE knowledge.chunks SET translation_status = NULL, review_status = 'APPROVED', "
        + "rag_eligible = true WHERE id = ?", chunk);
    assertThat(db.queryForObject("SELECT rag_eligible FROM knowledge.chunks WHERE id = ?", Boolean.class, chunk)).isTrue();
    for (String assignment : List.of("review_status = 'PUBLISHED'", "translation_status = 'translated'",
        "review_status = NULL", "rag_eligible = NULL", "text = NULL", "source_url = NULL", "fetched_at = NULL")) {
      assertThatThrownBy(() -> db.update("UPDATE knowledge.chunks SET " + assignment + " WHERE id = ?", chunk))
          .isInstanceOf(DataIntegrityViolationException.class);
    }
  }

  @Test
  void searchIsGeneratedFromHeadingAndTextAndTracksContentChanges() {
    JdbcTemplate db = new JdbcTemplate(TestDatabase.fresh());
    UUID chunk = chunk(db, article(db));
    db.update("UPDATE knowledge.chunks SET heading = '[TEST] headingtoken', text = '[TEST] bodytoken' WHERE id = ?", chunk);
    assertThat(matches(db, chunk, "headingtoken & bodytoken")).isTrue();
    db.update("UPDATE knowledge.chunks SET heading = NULL, text = '[TEST] replacementtoken' WHERE id = ?", chunk);
    assertThat(matches(db, chunk, "headingtoken | bodytoken")).isFalse();
    assertThat(matches(db, chunk, "replacementtoken")).isTrue();
    assertThatThrownBy(() -> db.update("UPDATE knowledge.chunks SET search = ''::tsvector WHERE id = ?", chunk))
        .isInstanceOf(DataAccessException.class);
    assertThat(db.queryForObject("""
        SELECT indexdef FROM pg_indexes
        WHERE schemaname = 'knowledge' AND tablename = 'chunks' AND indexname = 'chunks_search_idx'
        """, String.class)).contains("USING gin (search)");
  }

  @Test
  void chunkKeysAreUniqueAndArticleOwnershipUsesTheExistingCascade() {
    JdbcTemplate db = new JdbcTemplate(TestDatabase.fresh());
    UUID article = article(db);
    UUID first = chunk(db, article);
    UUID second = chunk(db, article);
    assertThatThrownBy(() -> db.update("UPDATE knowledge.chunks SET chunk_key = ? WHERE id = ?", first.toString(), second))
        .isInstanceOf(DataIntegrityViolationException.class);
    assertThatThrownBy(() -> db.update("UPDATE knowledge.chunks SET article_id = ? WHERE id = ?", UUID.randomUUID(), first))
        .isInstanceOf(DataIntegrityViolationException.class);
    db.update("DELETE FROM knowledge.articles WHERE id = ?", article);
    assertThat(db.queryForObject("SELECT count(*) FROM knowledge.chunks WHERE article_id = ?", Integer.class, article)).isZero();
  }

  @Test
  void chunkEventsUseTheSharedAuditAndKeepItsVersionAndReviewerRules() {
    JdbcTemplate db = new JdbcTemplate(TestDatabase.fresh());
    UUID chunk = chunk(db, article(db));
    UUID reviewer = reviewer(db);
    event(db, "CHUNK", chunk, reviewer);
    db.update("UPDATE knowledge.review_events SET subject_version = ? WHERE subject_id = ?", "b".repeat(64), chunk);
    assertThatThrownBy(() -> event(db, "OTHER", chunk, reviewer)).isInstanceOf(DataIntegrityViolationException.class);
    assertThatThrownBy(() -> db.update("UPDATE knowledge.review_events SET subject_version = 'bad' WHERE subject_id = ?", chunk))
        .isInstanceOf(DataIntegrityViolationException.class);
    db.update("DELETE FROM accounts.users WHERE id = ?", reviewer);
    assertThat(db.queryForMap("SELECT subject_type, subject_version, reviewer_id FROM knowledge.review_events WHERE subject_id = ?", chunk))
        .containsEntry("subject_type", "CHUNK").containsEntry("subject_version", "b".repeat(64))
        .containsEntry("reviewer_id", null);
  }

  private static UUID article(JdbcTemplate db) {
    UUID id = UUID.randomUUID();
    db.update("""
        INSERT INTO knowledge.articles (id, title, topic, content, source_name, source_url)
        VALUES (?, '[TEST] Article', '[TEST] Topic', '[TEST] Content', '[TEST] Source', 'https://example.invalid/uc17-chunks')
        """, id);
    return id;
  }

  private static UUID reviewer(JdbcTemplate db) {
    UUID id = UUID.randomUUID();
    db.update("INSERT INTO accounts.users (id, email, display_name, is_synthetic) VALUES (?, ?, '[TEST] Reviewer', true)",
        id, id + "@example.invalid");
    return id;
  }

  private static UUID chunk(JdbcTemplate db, UUID article) {
    UUID id = UUID.randomUUID();
    db.update("""
        INSERT INTO knowledge.chunks (id, article_id, chunk_key, text, language, text_sha256, source_url, fetched_at)
        VALUES (?, ?, ?, '[TEST] Synthetic passage', 'vi', ?, 'https://example.invalid/uc17-chunks', ?)
        """, id, article, id.toString(), "a".repeat(64), OffsetDateTime.parse("2026-11-03T08:17:52.274596Z"));
    return id;
  }

  private static void event(JdbcTemplate db, String type, UUID subject, UUID reviewer) {
    db.update("""
        INSERT INTO knowledge.review_events (id, subject_type, subject_id, reviewer_id, decision, note)
        VALUES (?, ?, ?, ?, 'APPROVED', '[TEST] Existing audit')
        """, UUID.randomUUID(), type, subject, reviewer);
  }

  private static boolean matches(JdbcTemplate db, UUID chunk, String query) {
    return Boolean.TRUE.equals(db.queryForObject("SELECT search @@ to_tsquery('simple', ?) FROM knowledge.chunks WHERE id = ?",
        Boolean.class, query, chunk));
  }
}
