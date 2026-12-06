package knowledge.chunks;

import static knowledge.review.ReviewDecision.Outcome.APPROVED;
import static knowledge.review.ReviewDecision.Outcome.RETURNED;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.Arrays;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import javax.sql.DataSource;
import knowledge.review.ReviewDecision;
import knowledge.review.ReviewItem;
import knowledge.review.ReviewSubjectHandler;
import knowledge.review.ReviewSubjectType;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.aop.framework.ProxyFactory;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.springframework.jdbc.support.JdbcTransactionManager;
import org.springframework.transaction.IllegalTransactionStateException;
import org.springframework.transaction.annotation.AnnotationTransactionAttributeSource;
import org.springframework.transaction.interceptor.TransactionInterceptor;
import org.springframework.transaction.support.TransactionTemplate;
import shared.domain.ReviewStatus;
import shared.web.ApiException;
import support.TestDatabase;

/** Real migrations plus the proposed knowledge.chunks table (test only) until V025 is on main. */
class ChunkReviewHandlerTest {
  private final UUID reviewer = UUID.randomUUID();
  private JdbcClient jdbc;
  private JdbcTransactionManager transactions;
  private TransactionTemplate transaction;
  private ChunkReviewHandler handler;

  @BeforeEach
  void setUp() {
    DataSource dataSource = TestDatabase.fresh();
    var schema = new ResourceDatabasePopulator(new ClassPathResource("knowledge-ingest/proposed_knowledge_chunks.sql"));
    schema.setSqlScriptEncoding("UTF-8");
    schema.execute(dataSource);
    jdbc = JdbcClient.create(dataSource);
    transactions = new JdbcTransactionManager(dataSource);
    transaction = new TransactionTemplate(transactions);
    handler = new ChunkReviewHandler(new ChunkReviewRepository(jdbc));
  }

  @ParameterizedTest
  @CsvSource(nullValues = "NULL", value = {
      "NULL, true", "auto_verified, true", "reviewer_corrected, true", "pending, false", "flagged, false"})
  void approvalSwitchesOnOnlyChunksWithAUsableTranslation(String translation, boolean eligible) {
    UUID chunk = chunk(article("APPROVED"), "DRAFT", translation);
    assertThat(state(chunk)).isEqualTo("DRAFT/false");

    apply(chunk, APPROVED, null);

    assertThat(state(chunk)).isEqualTo("APPROVED/" + eligible);
  }

  @ParameterizedTest
  @ValueSource(strings = {"DRAFT", "PENDING_REVIEW", "RETURNED", "RETIRED"})
  void anApprovedChunkStaysOutOfRagUntilItsArticleIsApproved(String articleStatus) {
    UUID article = article(articleStatus);
    UUID good = chunk(article, "DRAFT", "auto_verified");
    UUID flagged = chunk(article, "DRAFT", "flagged");
    UUID undecided = chunk(article, "DRAFT", "auto_verified");
    UUID returned = chunk(article, "DRAFT", "auto_verified");
    apply(good, APPROVED, null);
    apply(flagged, APPROVED, null);
    apply(returned, RETURNED, "[TEST] Sai thuật ngữ.");
    assertThat(state(good)).isEqualTo("APPROVED/false");

    setArticle(article, "APPROVED");

    assertThat(state(good)).isEqualTo("APPROVED/true");
    assertThat(state(flagged)).isEqualTo("APPROVED/false");
    assertThat(state(undecided)).isEqualTo("DRAFT/false");
    assertThat(state(returned)).isEqualTo("RETURNED/false");
  }

  @Test
  void withdrawingTheArticleSwitchesItsChunksOffAndLeavesOtherArticlesAlone() {
    UUID article = article("APPROVED");
    UUID chunk = chunk(article, "DRAFT", "auto_verified");
    UUID other = chunk(article("APPROVED"), "DRAFT", "auto_verified");
    apply(chunk, APPROVED, null);
    apply(other, APPROVED, null);

    setArticle(article, "RETIRED");

    assertThat(state(chunk)).isEqualTo("APPROVED/false");
    assertThat(state(other)).isEqualTo("APPROVED/true");
  }

  @ParameterizedTest
  @ValueSource(strings = {"verified_at = NULL", "is_synthetic = true"})
  void unverifiedOrSyntheticArticlesNeverFeedRag(String change) {
    UUID article = article("APPROVED");
    UUID chunk = chunk(article, "DRAFT", "auto_verified");
    jdbc.sql("UPDATE knowledge.articles SET " + change + " WHERE id = ?").param(article).update();

    apply(chunk, APPROVED, null);

    assertThat(state(chunk)).isEqualTo("APPROVED/false");
  }

  @Test
  void returningRequiresNoteAndKeepsTheChunkOutOfRag() {
    UUID chunk = chunk(article("APPROVED"), "PENDING_REVIEW", "auto_verified");
    for (String note : Arrays.asList(null, " ")) {
      assertThatThrownBy(() -> apply(chunk, RETURNED, note))
          .isInstanceOfSatisfying(ApiException.class,
              error -> assertThat(error.code()).isEqualTo("CHUNK_REVIEW_NOTE_REQUIRED"));
    }
    assertThat(state(chunk)).isEqualTo("PENDING_REVIEW/false");

    apply(chunk, RETURNED, "[TEST] Thiếu điều kiện tuổi.");

    assertThat(state(chunk)).isEqualTo("RETURNED/false");
  }

  @ParameterizedTest
  @ValueSource(strings = {"APPROVED", "RETURNED", "RETIRED"})
  void aChunkThatIsNotWaitingCannotBeDecidedAgain(String status) {
    UUID chunk = chunk(article("APPROVED"), status, "auto_verified");

    assertNotFound(chunk, APPROVED);
    assertNotFound(chunk, RETURNED);

    assertThat(state(chunk)).isEqualTo(status + "/false");
  }

  @Test
  void invalidDecisionsAndUnknownChunksAreRejected() {
    UUID id = UUID.randomUUID();
    assertNotFound(id, APPROVED);
    for (ReviewDecision decision : Arrays.asList(
        null,
        new ReviewDecision(ReviewSubjectType.RULE, id, reviewer, APPROVED, null),
        new ReviewDecision(ReviewSubjectType.CHUNK, null, reviewer, APPROVED, null),
        new ReviewDecision(ReviewSubjectType.CHUNK, id, null, APPROVED, null),
        new ReviewDecision(ReviewSubjectType.CHUNK, id, reviewer, null, null))) {
      assertThatThrownBy(() -> transaction.executeWithoutResult(status -> handler.apply(decision)))
          .isInstanceOfSatisfying(ApiException.class,
              error -> assertThat(error.code()).isEqualTo("INVALID_CHUNK_REVIEW"));
    }
  }

  @Test
  void pendingListsExactlyTheChunksTheQueueCanDecide() {
    UUID article = article("APPROVED");
    for (String status : new String[] {"DRAFT", "PENDING_REVIEW", "APPROVED", "RETURNED", "RETIRED"}) {
      UUID chunk = chunk(article, status, "auto_verified");
      boolean listed = handler.pending().stream().anyMatch(item -> item.subjectId().equals(chunk));
      boolean accepted;
      try {
        apply(chunk, APPROVED, null);
        accepted = true;
      } catch (ApiException e) {
        accepted = false;
      }
      assertThat(listed).as(status).isEqualTo(accepted).isEqualTo(status.endsWith("REVIEW") || status.equals("DRAFT"));
    }
    assertThat(handler.pending()).isEmpty();
  }

  @Test
  void pendingDescribesEachChunkWithItsArticleSourceAndWarnings() {
    UUID article = article("DRAFT");
    UUID plain = chunk(article, "DRAFT", "auto_verified");
    jdbc.sql("UPDATE knowledge.chunks SET chunk_key = 'b', heading = '[TEST] Mục' WHERE id = ?").param(plain).update();
    UUID urgent = chunk(article, "PENDING_REVIEW", "flagged");
    jdbc.sql("""
        UPDATE knowledge.chunks SET chunk_key = 'c', heading_path = '{"[TEST] Bài","Khi nào gọi 115"}',
          scope_tags = '{emergency,stale_source}', text = repeat('x', 400)
        WHERE id = ?""").param(urgent).update();
    UUID untitled = chunk(article, "DRAFT", null);
    jdbc.sql("UPDATE knowledge.chunks SET chunk_key = 'a' WHERE id = ?").param(untitled).update();

    var items = handler.pending();

    assertThat(items).extracting(ReviewItem::subjectId).containsExactly(urgent, untitled, plain);
    ReviewItem first = items.getFirst();
    assertThat(first.subjectType()).isEqualTo(ReviewSubjectType.CHUNK);
    assertThat(first.title()).isEqualTo("[TEST] Bài › Khi nào gọi 115");
    assertThat(first.summary()).hasSize(300);
    assertThat(first.authorId()).isNull();
    assertThat(first.submittedAt()).isNull();
    assertThat(first.sourceName()).isEqualTo("[TEST] Nguồn");
    assertThat(first.sourceUrl()).isEqualTo("https://example.invalid/a");
    assertThat(first.status()).isEqualTo(ReviewStatus.PENDING_REVIEW);
    assertThat(first.flags()).containsExactly("emergency", "stale_source", "translation_flagged");
    assertThat(items.get(1).title()).isEqualTo("[TEST] Bài");
    assertThat(items.get(1).flags()).isEmpty();
    assertThat(items.get(2).title()).isEqualTo("[TEST] Mục");
    assertThat(items.get(2).summary()).isEqualTo("[TEST] Đoạn");
  }

  @Test
  void theChangeRollsBackWithTheQueueTransaction() {
    UUID chunk = chunk(article("APPROVED"), "DRAFT", "auto_verified");
    transaction.executeWithoutResult(status -> {
      handler.apply(decision(chunk, APPROVED, null));
      assertThat(state(chunk)).isEqualTo("APPROVED/true");
      status.setRollbackOnly();
    });
    assertThat(state(chunk)).isEqualTo("DRAFT/false");
  }

  @Test
  void theHandlerRefusesToRunOutsideTheQueueTransaction() {
    UUID chunk = chunk(article("APPROVED"), "DRAFT", "auto_verified");
    ProxyFactory proxy = new ProxyFactory(handler);
    proxy.addAdvice(new TransactionInterceptor(transactions, new AnnotationTransactionAttributeSource()));
    ReviewSubjectHandler transactional = (ReviewSubjectHandler) proxy.getProxy();

    assertThatThrownBy(() -> transactional.apply(decision(chunk, APPROVED, null)))
        .isInstanceOf(IllegalTransactionStateException.class);
    assertThat(state(chunk)).isEqualTo("DRAFT/false");

    transaction.executeWithoutResult(status -> transactional.apply(decision(chunk, APPROVED, null)));
    assertThat(state(chunk)).isEqualTo("APPROVED/true");
  }

  @Test
  void aChunkDecisionWaitsForAConcurrentArticleDecision() throws Exception {
    UUID article = article("PENDING_REVIEW");
    UUID chunk = chunk(article, "DRAFT", "auto_verified");
    CompletableFuture<Void> concurrent = transaction.execute(status -> {
      updateArticle(article, "APPROVED");
      handler.articleReviewed(article);
      CompletableFuture<Void> started = CompletableFuture.runAsync(() -> apply(chunk, APPROVED, null));
      assertThatThrownBy(() -> started.get(500, TimeUnit.MILLISECONDS))
          .isInstanceOf(java.util.concurrent.TimeoutException.class);
      return started;
    });
    concurrent.get(10, TimeUnit.SECONDS);
    assertThat(state(chunk)).isEqualTo("APPROVED/true");
  }

  @Test
  void anArticleDecisionWaitsForAConcurrentChunkDecision() throws Exception {
    UUID article = article("PENDING_REVIEW");
    UUID chunk = chunk(article, "DRAFT", "auto_verified");
    CompletableFuture<Void> concurrent = transaction.execute(status -> {
      handler.apply(decision(chunk, APPROVED, null));
      CompletableFuture<Void> started = CompletableFuture.runAsync(() -> setArticle(article, "APPROVED"));
      assertThatThrownBy(() -> started.get(500, TimeUnit.MILLISECONDS))
          .isInstanceOf(java.util.concurrent.TimeoutException.class);
      return started;
    });
    concurrent.get(10, TimeUnit.SECONDS);
    assertThat(state(chunk)).isEqualTo("APPROVED/true");
  }

  private UUID article(String status) {
    UUID id = UUID.randomUUID();
    jdbc.sql("""
        INSERT INTO knowledge.articles (id, title, topic, content, source_name, source_url, verified_at, review_status)
        VALUES (?, '[TEST] Bài', 'test', '[TEST] Nội dung', '[TEST] Nguồn', 'https://example.invalid/a', now(), ?)
        """).params(id, status).update();
    return id;
  }

  private UUID chunk(UUID article, String status, String translation) {
    UUID id = UUID.randomUUID();
    jdbc.sql("""
        INSERT INTO knowledge.chunks (id, article_id, chunk_key, text, language, text_sha256, review_status,
          source_url, fetched_at, translation_status)
        VALUES (?, ?, ?, '[TEST] Đoạn', 'vi', repeat('0', 64), ?, 'https://example.invalid/a', now(), ?)
        """).params(Arrays.asList(id, article, id.toString(), status, translation)).update();
    return id;
  }

  private void setArticle(UUID article, String status) {
    transaction.executeWithoutResult(tx -> {
      updateArticle(article, status);
      handler.articleReviewed(article);
    });
  }

  private void updateArticle(UUID article, String status) {
    jdbc.sql("UPDATE knowledge.articles SET review_status = ? WHERE id = ?").params(status, article).update();
  }

  private void assertNotFound(UUID chunk, ReviewDecision.Outcome outcome) {
    assertThatThrownBy(() -> apply(chunk, outcome, "[TEST] Ghi chú"))
        .isInstanceOfSatisfying(ApiException.class,
            error -> assertThat(error.code()).isEqualTo("NOT_FOUND"));
  }

  private void apply(UUID chunk, ReviewDecision.Outcome outcome, String note) {
    transaction.executeWithoutResult(status -> handler.apply(decision(chunk, outcome, note)));
  }

  private ReviewDecision decision(UUID chunk, ReviewDecision.Outcome outcome, String note) {
    return new ReviewDecision(ReviewSubjectType.CHUNK, chunk, reviewer, outcome, note);
  }

  private String state(UUID chunk) {
    return jdbc.sql("SELECT review_status || '/' || rag_eligible FROM knowledge.chunks WHERE id = ?")
        .param(chunk).query(String.class).single();
  }
}
