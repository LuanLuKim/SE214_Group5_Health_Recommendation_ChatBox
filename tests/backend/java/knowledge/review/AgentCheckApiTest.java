package knowledge.review;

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
import java.util.stream.IntStream;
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

/** UC-17 manual agent checks over real HTTP guards and PostgreSQL. */
@SpringBootTest(classes = HealthAssistantApplication.class)
@AutoConfigureMockMvc
@ActiveProfiles("postgres")
class AgentCheckApiTest {
  private static final String ROOT = "/api/v1/knowledge/agent-checks";
  @Autowired MockMvc mvc;
  @Autowired JdbcTemplate db;
  @Autowired ObjectMapper json;
  @Autowired AccessTokenService tokens;
  UUID expert;
  UUID admin;
  UUID user;
  String csrf;

  @DynamicPropertySource
  static void database(DynamicPropertyRegistry properties) throws Exception {
    try (Connection connection = TestDatabase.server().getPostgresDatabase().getConnection();
        Statement statement = connection.createStatement()) {
      statement.execute("CREATE DATABASE agent_check_api");
    }
    properties.add("spring.datasource.url", () -> TestDatabase.jdbcUrl("agent_check_api"));
    properties.add("spring.datasource.username", () -> "postgres");
    properties.add("spring.datasource.password", () -> "postgres");
    properties.add("app.data-mode", () -> "postgres");
    properties.add("app.accounts.auth-token.secret", () -> "test-only-auth-token-secret-at-least-32-bytes");
    properties.add("app.rate-limit-per-minute", () -> "10000");
  }

  @BeforeEach
  void setup() throws Exception {
    db.update("DELETE FROM knowledge.agent_checks");
    expert = account("CONTENT_EXPERT");
    admin = account("ADMIN");
    user = account("USER");
    csrf = mvc.perform(get("/api/v1/csrf")).andReturn().getResponse().getCookie("XSRF-TOKEN").getValue();
  }

  @Test
  void recordsACheckWithTheServerSideReviewerAndReadsItBack() throws Exception {
    JsonNode created = response(as(expert, post(ROOT).content(body(Map.of(
        "question", "  [TEST] Câu hỏi  ", "answer", "[TEST] Trả lời",
        "references", List.of(Map.of("name", " [TEST] Nguồn ", "url", "https://example.invalid/a")),
        "verdict", "FAIL", "note", " [TEST] Thiếu nguồn ", "errorCategory", "CONTENT")))), 201).path("data");

    assertThat(created.path("question").asText()).isEqualTo("[TEST] Câu hỏi");
    assertThat(created.path("references").get(0).path("name").asText()).isEqualTo("[TEST] Nguồn");
    assertThat(created.path("note").asText()).isEqualTo("[TEST] Thiếu nguồn");
    assertThat(created.path("reviewerId").asText()).isEqualTo(expert.toString());
    assertThat(Instant.parse(created.path("reviewedAt").asText())).isNotNull();

    JsonNode read = response(as(expert, get(ROOT + "/" + created.path("id").asText())), 200).path("data");
    assertThat(read).isEqualTo(created);
  }

  @Test
  void optionalFieldsDefaultAndTheListFiltersAndPaginates() throws Exception {
    response(as(expert, post(ROOT).content(check("PASS", null))), 201);
    response(as(expert, post(ROOT).content(check("FAIL", "RULE"))), 201);
    response(as(expert, post(ROOT).content(check("FAIL", "RESPONSE"))), 201);

    mvc.perform(as(expert, get(ROOT).param("limit", "2")))
        .andExpect(status().isOk()).andExpect(jsonPath("$.meta.total").value(3))
        .andExpect(jsonPath("$.meta.totalPages").value(2))
        .andExpect(jsonPath("$.data.length()").value(2))
        .andExpect(jsonPath("$.data[0].errorCategory").value("RESPONSE"));
    mvc.perform(as(expert, get(ROOT).param("verdict", "FAIL").param("errorCategory", "RULE")))
        .andExpect(status().isOk()).andExpect(jsonPath("$.meta.total").value(1));
    JsonNode passed = response(as(expert, get(ROOT).param("verdict", "PASS")), 200).path("data").get(0);
    assertThat(passed.path("note").asText()).isEmpty();
    assertThat(passed.path("errorCategory").isNull()).isTrue();
    assertThat(passed.path("references")).isEmpty();
    mvc.perform(as(expert, get(ROOT).param("from", "2999-01-01T00:00:00Z")))
        .andExpect(status().isOk()).andExpect(jsonPath("$.meta.total").value(0));
  }

  @Test
  void invalidBodiesStoreNothing() throws Exception {
    List<Map<String, Object>> references = IntStream.range(0, 21)
        .mapToObj(i -> Map.<String, Object>of("name", "n", "url", "https://example.invalid/" + i)).toList();
    List<String> bodies = List.of(
        "{}",
        body(Map.of("question", " ", "answer", "a", "verdict", "PASS")),
        body(Map.of("question", "q".repeat(4001), "answer", "a", "verdict", "PASS")),
        body(Map.of("question", "q", "answer", "a".repeat(12001), "verdict", "PASS")),
        body(Map.of("question", "q", "answer", "a", "verdict", "MAYBE")),
        body(Map.of("question", "q", "answer", "a", "verdict", "PASS", "errorCategory", "OTHER")),
        body(Map.of("question", "q", "answer", "a", "verdict", "PASS", "reviewerId", user.toString())),
        body(Map.of("question", "q", "answer", "a", "verdict", "PASS", "note", "a\u0000b")),
        body(Map.of("question", "q", "answer", "a", "verdict", "PASS", "references", references)),
        body(Map.of("question", "q", "answer", "a", "verdict", "PASS",
            "references", List.of(Map.of("name", "n", "url", "ftp://example.invalid/a")))),
        body(Map.of("question", "q", "answer", "a", "verdict", "PASS",
            "references", List.of(Map.of("name", "n", "url", "https://u:p@example.invalid/a")))),
        body(Map.of("question", "q", "answer", "a", "verdict", "PASS",
            "references", List.of(Map.of("name", "n", "url", "https://example.invalid/a", "x", 1)))));
    for (String body : bodies) {
      mvc.perform(as(expert, post(ROOT).content(body)))
          .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("INVALID_AGENT_CHECK"));
    }
    assertThat(db.queryForObject("SELECT count(*) FROM knowledge.agent_checks", Integer.class)).isZero();
  }

  @Test
  void badQueriesAndUnknownIdsReturnSafeErrors() throws Exception {
    for (String query : List.of("?verdict=X", "?errorCategory=X", "?limit=0", "?unknown=1", "?from=yesterday",
        "?from=2026-12-02T00:00:00Z&to=2026-12-01T00:00:00Z")) {
      mvc.perform(as(expert, get(ROOT + query)))
          .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("INVALID_QUERY"));
    }
    mvc.perform(as(expert, get(ROOT + "/" + UUID.randomUUID()))).andExpect(status().isNotFound());
    mvc.perform(as(expert, get(ROOT + "/not-a-uuid"))).andExpect(status().isNotFound());
  }

  @Test
  void detailReadsAndPreviouslyIssuedCookiesRespectTheCurrentReviewPermission() throws Exception {
    JsonNode created = response(as(expert, post(ROOT).content(check("FAIL", "RESPONSE"))), 201).path("data");
    String detail = ROOT + "/" + created.path("id").asText();
    for (UUID actor : List.of(user, admin)) {
      mvc.perform(as(actor, get(detail))).andExpect(status().isForbidden());
    }
    mvc.perform(get(detail)).andExpect(status().isUnauthorized());
    Cookie oldCookie = access(expert);
    db.update("DELETE FROM accounts.user_roles WHERE user_id = ?", expert);
    mvc.perform(get(detail).cookie(oldCookie)).andExpect(status().isForbidden());
    mvc.perform(get(ROOT).cookie(oldCookie)).andExpect(status().isForbidden());
    mvc.perform(post(ROOT).cookie(oldCookie, new Cookie("XSRF-TOKEN", csrf)).header("X-XSRF-TOKEN", csrf)
        .contentType(MediaType.APPLICATION_JSON).content(check("PASS", null))).andExpect(status().isForbidden());
    assertThat(db.queryForObject("SELECT count(*) FROM knowledge.agent_checks", Integer.class)).isEqualTo(1);
  }

  @Test
  void onlyContentReviewersWithCsrfCanUseTheRoutes() throws Exception {
    for (UUID actor : List.of(user, admin)) {
      mvc.perform(as(actor, get(ROOT))).andExpect(status().isForbidden());
      mvc.perform(as(actor, post(ROOT).content(check("PASS", null)))).andExpect(status().isForbidden());
    }
    mvc.perform(get(ROOT)).andExpect(status().isUnauthorized());
    mvc.perform(post(ROOT).cookie(access(expert)).contentType(MediaType.APPLICATION_JSON).content(check("PASS", null)))
        .andExpect(status().isForbidden());
    assertThat(db.queryForObject("SELECT count(*) FROM knowledge.agent_checks", Integer.class)).isZero();
  }

  private String check(String verdict, String category) throws Exception {
    return body(category == null
        ? Map.of("question", "[TEST] q", "answer", "[TEST] a", "verdict", verdict)
        : Map.of("question", "[TEST] q", "answer", "[TEST] a", "verdict", verdict, "errorCategory", category));
  }

  private String body(Map<String, Object> value) throws Exception {
    return json.writeValueAsString(value);
  }

  private UUID account(String role) {
    UUID id = UUID.randomUUID();
    db.update("INSERT INTO accounts.users (id, email, display_name) VALUES (?, ?, '[TEST] Reviewer')", id, id + "@example.invalid");
    db.update("INSERT INTO accounts.user_roles (user_id, role) VALUES (?, ?)", id, role);
    return id;
  }

  private Cookie access(UUID actor) {
    return new Cookie("HA_ACCESS", tokens.issue(actor, Instant.now().plusSeconds(600)));
  }

  private MockHttpServletRequestBuilder as(UUID actor, MockHttpServletRequestBuilder request) {
    return request.cookie(access(actor), new Cookie("XSRF-TOKEN", csrf)).header("X-XSRF-TOKEN", csrf)
        .contentType(MediaType.APPLICATION_JSON);
  }

  private JsonNode response(MockHttpServletRequestBuilder request, int expected) throws Exception {
    return json.readTree(mvc.perform(request).andExpect(status().is(expected)).andReturn()
        .getResponse().getContentAsString(StandardCharsets.UTF_8));
  }
}
