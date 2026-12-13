package knowledge.authoring;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.Map;
import java.util.UUID;
import knowledge.chunks.ChunkReviewHandler;
import knowledge.review.ReviewContracts.ContentType;
import knowledge.review.ReviewDecision;
import knowledge.review.ReviewSubjectType;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.support.StaticListableBeanFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.support.JdbcTransactionManager;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;
import support.TestDatabase;

/** The optional V025 callback must see the article change and share the event transaction. */
class ContentReviewChunkCallbackTest {
  JdbcTemplate db;
  TransactionTemplate transaction;
  UUID article;
  UUID reviewer;
  ContentReviewHandler handler;
  ChunkReviewHandler chunks;

  @BeforeEach
  void setup() {
    var dataSource = TestDatabase.fresh();
    db = new JdbcTemplate(dataSource);
    transaction = new TransactionTemplate(new JdbcTransactionManager(dataSource));
    reviewer = UUID.randomUUID();
    article = UUID.randomUUID();
    db.update("INSERT INTO accounts.users (id, email, display_name) VALUES (?, ?, '[TEST] Reviewer')", reviewer, reviewer + "@example.invalid");
    db.update("""
        INSERT INTO knowledge.articles (id, title, topic, content, source_name, source_url, review_status)
        VALUES (?, '[TEST] Article', 'Test', '[TEST] Content', '[TEST] Source', 'https://example.invalid', 'PENDING_REVIEW')
        """, article);
    chunks = mock(ChunkReviewHandler.class);
    var provider = new StaticListableBeanFactory(Map.of("chunks", chunks)).getBeanProvider(ChunkReviewHandler.class);
    handler = new ContentReviewHandler(new ContentReviewRepository(JdbcClient.create(dataSource), new ObjectMapper(), ContentType.ARTICLE), provider);
  }

  @Test
  void callbackSeesThePublishedArticleBeforeTheTransactionCommits() {
    doAnswer(call -> {
      assertThat(TransactionSynchronizationManager.isActualTransactionActive()).isTrue();
      assertThat(state()).isEqualTo("APPROVED");
      return null;
    }).when(chunks).articleReviewed(article);
    transaction.executeWithoutResult(status -> handler.apply(decision()));
    verify(chunks).articleReviewed(article);
  }

  @Test
  void callbackFailureRollsBackArticleAndEventTogether() {
    doAnswer(call -> { throw new IllegalStateException("[TEST] Chunk storage failure"); }).when(chunks).articleReviewed(article);
    assertThatThrownBy(() -> transaction.executeWithoutResult(status -> {
      db.update("""
          INSERT INTO knowledge.review_events (id, subject_type, subject_id, reviewer_id, decision)
          VALUES (?, 'ARTICLE', ?, ?, 'APPROVED')
          """, UUID.randomUUID(), article, reviewer);
      handler.apply(decision());
    })).isInstanceOf(IllegalStateException.class);
    assertThat(state()).isEqualTo("PENDING_REVIEW");
    assertThat(db.queryForObject("SELECT count(*) FROM knowledge.review_events", Integer.class)).isZero();
  }

  private ReviewDecision decision() {
    return new ReviewDecision(ReviewSubjectType.ARTICLE, article, reviewer, ReviewDecision.Outcome.APPROVED, "");
  }
  private String state() { return db.queryForObject("SELECT review_status FROM knowledge.articles WHERE id = ?", String.class, article); }
}
