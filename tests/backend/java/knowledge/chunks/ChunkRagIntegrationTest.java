package knowledge.chunks;

import static knowledge.review.ReviewDecision.Outcome.APPROVED;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import accounts.auth.AccessTokenService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import integrations.PythonServiceClient;
import jakarta.servlet.http.Cookie;
import java.sql.Connection;
import java.sql.Statement;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import knowledge.authoring.ArticleDrafts;
import knowledge.api.KnowledgeRetriever;
import knowledge.review.ReviewDecision;
import knowledge.review.ReviewHandlers;
import knowledge.review.ReviewSubjectType;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.aop.support.AopUtils;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.IllegalTransactionStateException;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import shared.web.ApiException;
import support.TestDatabase;
import system.HealthAssistantApplication;

/** Registered handlers + real V025/retriever/security/transactions; only the external AI is stubbed. */
@SpringBootTest(classes = HealthAssistantApplication.class)
@AutoConfigureMockMvc
@ActiveProfiles("postgres")
class ChunkRagIntegrationTest {
  private static final String REVIEWS = "/api/v1/knowledge/reviews";
  @Autowired MockMvc mvc;
  @Autowired JdbcTemplate db;
  @Autowired ObjectMapper json;
  @Autowired AccessTokenService tokens;
  @Autowired ReviewHandlers handlers;
  @Autowired ChunkReviewHandler chunks;
  @Autowired KnowledgeRetriever retriever;
  @Autowired PlatformTransactionManager transactions;
  @Autowired ArticleDrafts articles;
  @MockitoBean(name = "aiService") PythonServiceClient ai;
  private UUID reviewer;
  private UUID reader;
  private String csrf;

  @DynamicPropertySource
  static void database(DynamicPropertyRegistry properties) throws Exception {
    try (Connection connection = TestDatabase.server().getPostgresDatabase().getConnection();
        Statement statement = connection.createStatement()) {
      statement.execute("CREATE DATABASE chunk_rag_integration");
    }
    properties.add("spring.datasource.url", () -> TestDatabase.jdbcUrl("chunk_rag_integration"));
    properties.add("spring.datasource.username", () -> "postgres");
    properties.add("spring.datasource.password", () -> "postgres");
    properties.add("app.data-mode", () -> "postgres");
    properties.add("app.seed-synthetic", () -> "false");
    properties.add("app.accounts.terms-version", () -> "v1");
    properties.add("app.accounts.auth-token.secret", () -> "test-only-auth-token-secret-at-least-32-bytes");
    properties.add("app.chat.rag.max-chunks", () -> "2");
    properties.add("app.rate-limit-per-minute", () -> "10000");
  }

  @BeforeEach
  void setup() throws Exception {
    db.update("DELETE FROM knowledge.review_events");
    db.update("DELETE FROM knowledge.articles");
    db.update("DELETE FROM chat.sessions");
    reviewer = UUID.randomUUID();
    db.update("INSERT INTO accounts.users (id, email, display_name) VALUES (?, ?, '[TEST] Reviewer')",
        reviewer, reviewer + "@example.invalid");
    reader = UUID.randomUUID();
    db.update("INSERT INTO accounts.users (id, email, display_name) VALUES (?, ?, '[TEST] Reader')",
        reader, reader + "@example.invalid");
    db.update("INSERT INTO accounts.user_roles (user_id, role) VALUES (?, 'CONTENT_EXPERT'), (?, 'USER')", reviewer, reader);
    db.update("""
        INSERT INTO accounts.consents
          (user_id, terms_version, adult_confirmed, accepted_at, health_data_processing_accepted, non_diagnostic_acknowledged)
        VALUES (?, 'v1', true, now(), true, true)
        """, reader);
    csrf = mvc.perform(get("/api/v1/csrf")).andReturn().getResponse().getCookie("XSRF-TOKEN").getValue();
  }

  @Test
  void registeredHandlerIsTransactionalAndAbsentInMockMode() {
    assertThat(handlers.handlerFor(ReviewSubjectType.CHUNK)).containsSame(chunks);
    assertThat(AopUtils.isAopProxy(chunks)).isTrue();
    UUID id = chunk(article(), "auto_verified", null);
    assertThatThrownBy(() -> chunks.apply(decision(id))).isInstanceOf(IllegalTransactionStateException.class);
    assertThatThrownBy(() -> chunks.articleReviewed(UUID.randomUUID())).isInstanceOf(IllegalTransactionStateException.class);
    assertThat(state(id)).isEqualTo("DRAFT/false");
    new ApplicationContextRunner().withUserConfiguration(ChunkReviewConfig.class)
        .withBean(JdbcClient.class, () -> mock(JdbcClient.class))
        .withInitializer(app -> app.getEnvironment().setActiveProfiles("mock"))
        .run(app -> assertThat(app).doesNotHaveBean(ChunkReviewHandler.class));
  }

  @ParameterizedTest
  @ValueSource(booleans = {true, false})
  void eitherApprovalOrderPublishesOnlyAfterBothDecisions(boolean chunkFirst) throws Exception {
    UUID article = article();
    UUID id = chunk(article, "auto_verified", null);
    if (chunkFirst) approveChunk(id); else decideArticle(article, "APPROVED", 200);
    assertThat(retriever.retrieve("ragintegration", 20)).isEmpty();
    if (chunkFirst) decideArticle(article, "APPROVED", 200); else approveChunk(id);

    assertThat(state(id)).isEqualTo("APPROVED/true");
    assertThat(retriever.retrieve("ragintegration", 20)).extracting(chunk -> chunk.id()).containsExactly(id.toString());
    assertThat(db.queryForMap("SELECT reviewer_id, subject_version, decision FROM knowledge.review_events WHERE subject_id = ?", id))
        .containsEntry("reviewer_id", reviewer).containsEntry("subject_version", null).containsEntry("decision", "APPROVED");
    assertThat(events(article)).isEqualTo(1);
    assertThat(events(id)).isEqualTo(1);
  }

  @Test
  void articleCallbackFailureRollsBackPublicationAndItsAuditWithoutLosingTheChunkDecision() throws Exception {
    UUID article = article();
    UUID id = chunk(article, "auto_verified", null);
    approveChunk(id);
    db.execute("ALTER TABLE knowledge.chunks ADD CONSTRAINT test_no_rag CHECK (NOT rag_eligible)");
    try {
      decideArticle(article, "APPROVED", 500);
      assertThat(db.queryForMap("SELECT review_status, verified_at FROM knowledge.articles WHERE id = ?", article))
          .containsEntry("review_status", "PENDING_REVIEW").containsEntry("verified_at", null);
      assertThat(state(id)).isEqualTo("APPROVED/false");
      assertThat(events(article)).isZero();
      assertThat(events(id)).isEqualTo(1);
      assertThat(retriever.retrieve("ragintegration", 20)).isEmpty();
    } finally {
      db.execute("ALTER TABLE knowledge.chunks DROP CONSTRAINT test_no_rag");
    }
  }

  @Test
  void chunkHandlerFailureRollsBackTheEventInTheCallerTransaction() {
    UUID id = chunk(article(), "auto_verified", null);
    db.execute("ALTER TABLE knowledge.chunks ADD CONSTRAINT test_no_approval CHECK (review_status <> 'APPROVED')");
    try {
      assertThatThrownBy(() -> approveChunk(id)).isInstanceOf(DataIntegrityViolationException.class);
      assertThat(state(id)).isEqualTo("DRAFT/false");
      assertThat(events(id)).isZero();
    } finally {
      db.execute("ALTER TABLE knowledge.chunks DROP CONSTRAINT test_no_approval");
    }
  }

  @Test
  void aRepeatedChunkDecisionCannotCommitAnotherEvent() {
    UUID id = chunk(article(), "auto_verified", null);
    approveChunk(id);
    assertThatThrownBy(() -> approveChunk(id)).isInstanceOf(ApiException.class);
    assertThat(state(id)).isEqualTo("APPROVED/false");
    assertThat(events(id)).isEqualTo(1);
  }

  @Test
  void returningTheArticleClearsItsPreviouslyStoredEligibilityFlag() throws Exception {
    UUID article = article();
    UUID id = chunk(article, "auto_verified", null);
    approveChunk(id);
    decideArticle(article, "APPROVED", 200);
    assertThat(state(id)).isEqualTo("APPROVED/true");
    // Simulate a new review cycle; stale flags must be cleared by the real ARTICLE callback.
    db.update("UPDATE knowledge.articles SET review_status = 'PENDING_REVIEW' WHERE id = ?", article);
    decideArticle(article, "RETURNED", 200);
    assertThat(state(id)).isEqualTo("APPROVED/false");
    assertThat(retriever.retrieve("ragintegration", 20)).isEmpty();
    assertThat(events(article)).isEqualTo(2);
  }

  @Test
  @SuppressWarnings("unchecked")
  void authenticatedChatSendsRealRetrievedChunksWithCitationsAndItsConfiguredLimit() throws Exception {
    UUID article = article();
    for (int index = 0; index < 3; index++) approveChunk(chunk(article, "auto_verified", null));
    approveChunk(chunk(article, "flagged", null));
    approveChunk(chunk(article, "auto_verified", "foreign_service"));
    decideArticle(article, "APPROVED", 200);
    var expected = retriever.retrieve("[TEST] ragintegration", 2);
    assertThat(expected).hasSize(2);
    AtomicReference<Map<String, Object>> payload = new AtomicReference<>();
    when(ai.configured()).thenReturn(true);
    doAnswer(invocation -> {
      payload.set(invocation.getArgument(1));
      PythonServiceClient.StreamConsumer consumer = invocation.getArgument(2);
      consumer.onLine("data: {\"type\":\"done\",\"data\":{\"status\":\"COMPLETED\"}}");
      return null;
    }).when(ai).postStream(eq("/v1/chat/answer"), any(), any());

    var started = mvc.perform(as(reader, post("/api/v1/chat/messages"))
        .content("{\"message\":\"[TEST] ragintegration\",\"facts\":[]}"))
        .andExpect(status().isOk()).andExpect(request().asyncStarted()).andReturn();
    mvc.perform(asyncDispatch(started)).andExpect(status().isOk()).andExpect(content().string(org.hamcrest.Matchers.containsString("done")));

    assertThat(payload.get()).containsKey("safety_decision");
    List<Map<String, Object>> sent = (List<Map<String, Object>>) payload.get().get("chunks");
    assertThat(sent).hasSize(2);
    for (int index = 0; index < sent.size(); index++) {
      var actual = sent.get(index);
      var retrieved = expected.get(index);
      assertThat(actual).containsEntry("id", retrieved.id()).containsEntry("text", retrieved.text())
          .containsEntry("title", retrieved.title());
      assertThat(actual.get("source")).isEqualTo(Map.of("id", article.toString(), "name", "[TEST] Source",
          "url", "https://example.invalid/chunk", "verifiedAt", retrieved.source().verifiedAt()));
    }
  }

  @Test
  void editingPublishedArticleThenReviewingItAgainNeverRevivesItsOldChunks() throws Exception {
    UUID article = article();
    UUID old = chunk(article, "auto_verified", null);
    approveChunk(old); decideArticle(article, "APPROVED", 200);
    UUID otherArticle = article();
    UUID otherChunk = chunk(otherArticle, "auto_verified", null);
    approveChunk(otherChunk); decideArticle(otherArticle, "APPROVED", 200);
    assertThat(retriever.retrieve("ragintegration", 20)).extracting(item -> item.id()).contains(old.toString());
    mvc.perform(get("/api/v1/knowledge/articles/" + article)).andExpect(status().isOk());

    mvc.perform(as(patch("/api/v1/knowledge/articles/" + article)).content("{\"content\":\"[TEST] Updated content\"}"))
        .andExpect(status().isOk()).andExpect(jsonPath("$.data.reviewStatus").value("DRAFT"));
    assertThat(state(old)).isEqualTo("RETIRED/false");
    assertThat(state(otherChunk)).isEqualTo("APPROVED/true");
    assertThat(events(old)).isEqualTo(1);
    mvc.perform(get("/api/v1/knowledge/articles/" + article)).andExpect(status().isNotFound());
    assertThat(retriever.retrieve("ragintegration", 20)).extracting(item -> item.id()).containsExactly(otherChunk.toString());

    mvc.perform(as(post("/api/v1/knowledge/articles/" + article + "/submit")).content("{}"))
        .andExpect(status().isOk()).andExpect(jsonPath("$.data.reviewStatus").value("PENDING_REVIEW"));
    JsonNode firstReview = json.readTree(mvc.perform(as(get(REVIEWS + "/" + article).param("subjectType", "ARTICLE")))
        .andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
    String staleVersion = firstReview.at("/data/item/version").asText();
    decideArticle(article, "RETURNED", 200);
    mvc.perform(as(patch("/api/v1/knowledge/articles/" + article)).content("{\"title\":\"[TEST] Revised article\"}"))
        .andExpect(status().isOk()).andExpect(jsonPath("$.data.reviewStatus").value("DRAFT"));
    mvc.perform(as(post("/api/v1/knowledge/articles/" + article + "/submit")).content("{}"))
        .andExpect(status().isOk());
    mvc.perform(as(post(REVIEWS + "/" + article + "/decision")).content(json.createObjectNode()
            .put("subjectType", "ARTICLE").put("decision", "APPROVED").put("version", staleVersion).toString()))
        .andExpect(status().isConflict()).andExpect(jsonPath("$.error.code").value("REVIEW_SUBJECT_CHANGED"));
    decideArticle(article, "APPROVED", 200);
    mvc.perform(get("/api/v1/knowledge/articles/" + article)).andExpect(status().isOk())
        .andExpect(jsonPath("$.data.id").value(article.toString()))
        .andExpect(jsonPath("$.data.content").value("[TEST] Updated content"));
    assertThat(state(old)).isEqualTo("RETIRED/false");
    assertThat(retriever.retrieve("ragintegration", 20)).extracting(item -> item.id()).containsExactly(otherChunk.toString());
    assertThatThrownBy(() -> approveChunk(old)).isInstanceOf(ApiException.class);
    assertThat(events(old)).isEqualTo(1);
    UUID current = chunk(article, "auto_verified", null);
    assertThat(state(current)).isEqualTo("DRAFT/false");
    approveChunk(current);
    assertThat(retriever.retrieve("ragintegration", 20)).extracting(item -> item.id())
        .contains(current.toString(), otherChunk.toString()).doesNotContain(old.toString());
    assertThat(events(article)).isEqualTo(3);
  }

  @Test
  void anEditWaitsForAChunkDecisionAndThenRetiresTheCommittedChunk() throws Exception {
    UUID article = article(); decideArticle(article, "APPROVED", 200);
    UUID old = chunk(article, "auto_verified", null);
    CompletableFuture<Void> edit = new TransactionTemplate(transactions).execute(tx -> {
      handlers.apply(decision(old)); // Holds the article share lock and chunk update lock.
      CompletableFuture<Void> writer = CompletableFuture.runAsync(() -> articles.update(article,
          json.createObjectNode().put("title", "[TEST] Concurrent edit"), reviewer));
      assertThatThrownBy(() -> writer.get(500, TimeUnit.MILLISECONDS)).isInstanceOf(TimeoutException.class);
      return writer;
    });
    edit.get(10, TimeUnit.SECONDS);
    assertThat(state(old)).isEqualTo("RETIRED/false");
    assertThat(articles.get(article).reviewStatus().name()).isEqualTo("DRAFT");
    assertThat(retriever.retrieve("ragintegration", 20)).isEmpty();
  }

  @Test
  void aChunkDecisionWaitingBehindAnEditCannotApproveTheRetiredChunk() throws Exception {
    UUID article = article(); decideArticle(article, "APPROVED", 200);
    UUID old = chunk(article, "auto_verified", null);
    CompletableFuture<Void> decision = new TransactionTemplate(transactions).execute(tx -> {
      articles.update(article, json.createObjectNode().put("title", "[TEST] Editing first"), reviewer);
      CompletableFuture<Void> reader = CompletableFuture.runAsync(() ->
          assertThatThrownBy(() -> approveChunk(old)).isInstanceOf(ApiException.class));
      assertThatThrownBy(() -> reader.get(500, TimeUnit.MILLISECONDS)).isInstanceOf(TimeoutException.class);
      return reader;
    });
    decision.get(10, TimeUnit.SECONDS);
    assertThat(state(old)).isEqualTo("RETIRED/false");
    assertThat(events(old)).isZero();
  }

  private UUID article() {
    UUID id = UUID.randomUUID();
    db.update("""
        INSERT INTO knowledge.articles (id, title, topic, content, source_name, source_url, review_status)
        VALUES (?, '[TEST] Article', '[TEST]', '[TEST] Content', '[TEST] Source', 'https://example.invalid/article', 'PENDING_REVIEW')
        """, id);
    return id;
  }

  private UUID chunk(UUID article, String translation, String tag) {
    UUID id = UUID.randomUUID();
    db.update("""
        INSERT INTO knowledge.chunks (id, article_id, chunk_key, text, language, text_sha256,
          source_url, fetched_at, translation_status)
        VALUES (?, ?, ?, '[TEST] ragintegration', 'vi', ?, 'https://example.invalid/chunk', now(), ?)
        """, id, article, id.toString(), "a".repeat(64), translation);
    if (tag != null) db.update("UPDATE knowledge.chunks SET scope_tags = ARRAY[?]::text[] WHERE id = ?", tag, id);
    return id;
  }

  private ReviewDecision decision(UUID id) {
    return new ReviewDecision(ReviewSubjectType.CHUNK, id, reviewer, APPROVED, "[TEST] Chunk decision");
  }

  private void approveChunk(UUID id) {
    // The same public integration contract used by the queue: event, then owning handler, one tx.
    new TransactionTemplate(transactions).executeWithoutResult(status -> {
      db.update("""
          INSERT INTO knowledge.review_events (id, subject_type, subject_id, reviewer_id, decision, note)
          VALUES (?, 'CHUNK', ?, ?, 'APPROVED', '[TEST] Chunk decision')
          """, UUID.randomUUID(), id, reviewer);
      handlers.apply(decision(id));
    });
  }

  private void decideArticle(UUID id, String outcome, int expectedStatus) throws Exception {
    JsonNode detail = json.readTree(mvc.perform(as(get(REVIEWS + "/" + id).param("subjectType", "ARTICLE")))
        .andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
    var body = json.createObjectNode().put("subjectType", "ARTICLE").put("decision", outcome)
        .put("version", detail.at("/data/item/version").asText()).put("note", "[TEST] Article decision");
    mvc.perform(as(post(REVIEWS + "/" + id + "/decision")).content(body.toString()))
        .andExpect(status().is(expectedStatus));
  }

  private MockHttpServletRequestBuilder as(MockHttpServletRequestBuilder request) {
    return as(reviewer, request);
  }

  private MockHttpServletRequestBuilder as(UUID actor, MockHttpServletRequestBuilder request) {
    return request.cookie(new Cookie("HA_ACCESS", tokens.issue(actor, Instant.now().plusSeconds(600))),
        new Cookie("XSRF-TOKEN", csrf)).header("X-XSRF-TOKEN", csrf).contentType(MediaType.APPLICATION_JSON);
  }

  private String state(UUID id) {
    return db.queryForObject("SELECT review_status || '/' || rag_eligible FROM knowledge.chunks WHERE id = ?", String.class, id);
  }

  private int events(UUID id) {
    return db.queryForObject("SELECT count(*) FROM knowledge.review_events WHERE subject_id = ?", Integer.class, id);
  }
}
