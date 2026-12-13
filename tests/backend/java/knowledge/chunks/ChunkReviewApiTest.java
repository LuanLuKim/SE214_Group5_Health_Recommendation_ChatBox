package knowledge.chunks;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import accounts.auth.AccessTokenService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.Cookie;
import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.Statement;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import knowledge.api.KnowledgeRetriever;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import support.TestDatabase;
import system.HealthAssistantApplication;

/** UC-17: an expert reviews a loaded passage through the shared queue, and RAG then serves it. */
@SpringBootTest(classes = HealthAssistantApplication.class)
@AutoConfigureMockMvc
@ActiveProfiles("postgres")
class ChunkReviewApiTest {
  private static final String ROOT = "/api/v1/knowledge/reviews";
  @Autowired MockMvc mvc;
  @Autowired JdbcTemplate db;
  @Autowired ObjectMapper json;
  @Autowired AccessTokenService tokens;
  @Autowired KnowledgeRetriever retriever;
  UUID expert;
  UUID article;
  UUID chunk;
  String csrf;

  @DynamicPropertySource
  static void database(DynamicPropertyRegistry properties) throws Exception {
    try (Connection connection = TestDatabase.server().getPostgresDatabase().getConnection();
        Statement statement = connection.createStatement()) {
      statement.execute("CREATE DATABASE chunk_review_api");
    }
    properties.add("spring.datasource.url", () -> TestDatabase.jdbcUrl("chunk_review_api"));
    properties.add("spring.datasource.username", () -> "postgres");
    properties.add("spring.datasource.password", () -> "postgres");
    properties.add("app.data-mode", () -> "postgres");
    properties.add("app.accounts.auth-token.secret", () -> "test-only-auth-token-secret-at-least-32-bytes");
    properties.add("app.rate-limit-per-minute", () -> "10000");
  }

  @BeforeEach
  void setup() throws Exception {
    db.update("DELETE FROM knowledge.review_events");
    db.update("DELETE FROM knowledge.chunks");
    db.update("DELETE FROM knowledge.articles");
    expert = account("CONTENT_EXPERT");
    csrf = mvc.perform(get("/api/v1/csrf")).andReturn().getResponse().getCookie("XSRF-TOKEN").getValue();
    article = UUID.randomUUID();
    db.update("""
        INSERT INTO knowledge.articles (id, title, topic, content, source_name, source_url, verified_at, review_status)
        VALUES (?, '[TEST] Bài về da', '[TEST]', '[TEST]', '[TEST] Nguồn', 'https://example.invalid/article', now(), 'APPROVED')
        """, article);
    chunk = chunk("[TEST] Ngứa da", "[TEST] Nên dưỡng ẩm.", "DRAFT");
    chunk("[TEST] Đã bỏ", "[TEST] Không còn dùng.", "RETIRED");
  }

  @Test
  void loadedPassagesWaitInTheSharedQueueWithTheirWarningsAndOriginalText() throws Exception {
    mvc.perform(as(get(ROOT).param("subjectType", "CHUNK")))
        .andExpect(status().isOk()).andExpect(jsonPath("$.meta.total").value(1))
        .andExpect(jsonPath("$.data[0].id").value(chunk.toString()))
        .andExpect(jsonPath("$.data[0].subjectType").value("CHUNK"))
        .andExpect(jsonPath("$.data[0].title").value("[TEST] Ngứa da"))
        .andExpect(jsonPath("$.data[0].sourceName").value("[TEST] Nguồn"));

    JsonNode content = detail().path("content");
    assertThat(content.path("text").asText()).isEqualTo("[TEST] Nên dưỡng ẩm.");
    assertThat(content.path("originalText").asText()).isEqualTo("[TEST] Moisturise.");
    assertThat(content.path("translationStatus").asText()).isEqualTo("auto_verified");
    assertThat(content.path("scopeTags").get(0).asText()).isEqualTo("ui_leftover");
    assertThat(content.path("articleTitle").asText()).isEqualTo("[TEST] Bài về da");
    assertThat(content.path("articleReviewStatus").asText()).isEqualTo("APPROVED");
  }

  @Test
  void approvingAPassageOfAnApprovedArticlePutsItIntoRag() throws Exception {
    assertThat(retriever.retrieve("ngứa da", 5)).isEmpty();

    decide("APPROVED", version(), "", 200);

    assertThat(db.queryForMap("SELECT review_status, rag_eligible FROM knowledge.chunks WHERE id = ?", chunk))
        .containsEntry("review_status", "APPROVED").containsEntry("rag_eligible", true);
    assertThat(db.queryForObject("SELECT count(*) FROM knowledge.review_events WHERE subject_type = 'CHUNK' AND subject_id = ?",
        Integer.class, chunk)).isOne();
    assertThat(retriever.retrieve("ngứa da", 5)).extracting(KnowledgeRetriever.RetrievedChunk::id)
        .containsExactly(chunk.toString());
    mvc.perform(as(get(ROOT).param("subjectType", "CHUNK"))).andExpect(jsonPath("$.meta.total").value(0));
  }

  @Test
  void returningNeedsAReasonAndAStaleOrRepeatedDecisionIsRefused() throws Exception {
    String seen = version();
    decide("RETURNED", seen, "", 400);
    db.update("UPDATE knowledge.chunks SET text = '[TEST] Văn bản mới.' WHERE id = ?", chunk);
    decide("APPROVED", seen, "", 409);

    String current = version();
    decide("RETURNED", current, "[TEST] Sai nguồn", 200);
    decide("APPROVED", current, "", 409);
    assertThat(db.queryForMap("SELECT review_status, rag_eligible FROM knowledge.chunks WHERE id = ?", chunk))
        .containsEntry("review_status", "RETURNED").containsEntry("rag_eligible", false);
    mvc.perform(as(get(ROOT + "/" + chunk).param("subjectType", "CHUNK"))).andExpect(status().isNotFound());
  }

  private UUID chunk(String heading, String text, String reviewStatus) {
    UUID id = UUID.randomUUID();
    db.update("""
        INSERT INTO knowledge.chunks (id, article_id, chunk_key, heading, text, original_text, language, text_sha256,
          scope_tags, source_url, fetched_at, review_status, translation_status)
        VALUES (?, ?, ?, ?, ?, '[TEST] Moisturise.', 'vi', ?, ARRAY['ui_leftover'], 'https://example.invalid/chunk',
          now(), ?, 'auto_verified')
        """, id, article, id.toString(), heading, text, "a".repeat(64), reviewStatus);
    return id;
  }

  private JsonNode detail() throws Exception {
    return json.readTree(mvc.perform(as(get(ROOT + "/" + chunk).param("subjectType", "CHUNK")))
        .andExpect(status().isOk()).andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8)).path("data");
  }

  private String version() throws Exception {
    return detail().path("item").path("version").asText();
  }

  private void decide(String decision, String version, String note, int expected) throws Exception {
    mvc.perform(as(post(ROOT + "/" + chunk + "/decision").content(json.writeValueAsString(
            Map.of("subjectType", "CHUNK", "decision", decision, "version", version, "note", note)))))
        .andExpect(status().is(expected));
  }

  private UUID account(String role) {
    UUID id = UUID.randomUUID();
    db.update("INSERT INTO accounts.users (id, email, display_name) VALUES (?, ?, '[TEST] Reviewer')", id, id + "@example.invalid");
    db.update("INSERT INTO accounts.user_roles (user_id, role) VALUES (?, ?)", id, role);
    return id;
  }

  private MockHttpServletRequestBuilder as(MockHttpServletRequestBuilder request) {
    return request.cookie(new Cookie("HA_ACCESS", tokens.issue(expert, Instant.now().plusSeconds(600))),
            new Cookie("XSRF-TOKEN", csrf))
        .header("X-XSRF-TOKEN", csrf).contentType(MediaType.APPLICATION_JSON);
  }
}
