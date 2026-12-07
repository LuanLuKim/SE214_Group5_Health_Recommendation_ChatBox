package knowledge.review;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import accounts.auth.AccessTokenService;
import chat.api.AnonymousFeedbackResolution;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.Cookie;
import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.Statement;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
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
import org.springframework.transaction.IllegalTransactionStateException;
import support.TestDatabase;
import system.HealthAssistantApplication;

/** Real HTTP guards and PostgreSQL for M2's shared event + M4's anonymous feedback mutation. */
@SpringBootTest(classes = HealthAssistantApplication.class)
@AutoConfigureMockMvc
@ActiveProfiles("postgres")
class FeedbackApiTest {
  private static final String ROOT = "/api/v1/knowledge/feedback";
  private static final String RESOLVE = "{\"status\":\"RESOLVED\",\"note\":\"[TEST] Reviewed source\"}";
  private static final String EMAIL = "a.b@example.invalid";
  private static final String PHONE = "0912 345 678";
  private static final Instant DAY1 = Instant.parse("2026-11-20T08:00:00Z");
  private static final Instant DAY2 = DAY1.plusSeconds(86400);
  private static final Instant DAY3 = DAY2.plusSeconds(86400);
  private static final Instant DAY4 = DAY3.plusSeconds(86400);
  @Autowired MockMvc mvc;
  @Autowired JdbcTemplate db;
  @Autowired ObjectMapper json;
  @Autowired AccessTokenService tokens;
  @Autowired AnonymousFeedbackResolution resolution;
  UUID expert;
  UUID reviewerOnly;
  UUID admin;
  UUID user;
  UUID shared;
  UUID unshared;
  UUID recent;
  UUID done;
  String csrf;

  @DynamicPropertySource
  static void database(DynamicPropertyRegistry properties) throws Exception {
    try (Connection connection = TestDatabase.server().getPostgresDatabase().getConnection();
        Statement statement = connection.createStatement()) {
      statement.execute("CREATE DATABASE feedback_api");
    }
    properties.add("spring.datasource.url", () -> TestDatabase.jdbcUrl("feedback_api"));
    properties.add("spring.datasource.username", () -> "postgres");
    properties.add("spring.datasource.password", () -> "postgres");
    properties.add("app.data-mode", () -> "postgres");
    properties.add("app.seed-synthetic", () -> "true");
    properties.add("app.accounts.auth-token.secret", () -> "test-only-auth-token-secret-at-least-32-bytes");
    properties.add("app.rate-limit-per-minute", () -> "10000");
  }

  @BeforeEach
  void setup() throws Exception {
    db.update("DELETE FROM knowledge.review_events");
    db.update("DELETE FROM chat.feedback");
    db.update("INSERT INTO accounts.roles (role_key, name) VALUES ('FEEDBACK_REVIEW_ONLY', '[TEST] Review only') ON CONFLICT DO NOTHING");
    db.update("INSERT INTO accounts.role_permissions (role_key, permission_key) VALUES ('FEEDBACK_REVIEW_ONLY', 'CONTENT_REVIEW') ON CONFLICT DO NOTHING");
    expert = account("CONTENT_EXPERT");
    reviewerOnly = account("FEEDBACK_REVIEW_ONLY");
    admin = account("ADMIN");
    user = account("USER");
    csrf = mvc.perform(get("/api/v1/csrf")).andReturn().getResponse().getCookie("XSRF-TOKEN").getValue();
    shared = insert("INCORRECT", "[TEST] Contact " + EMAIL + " / " + PHONE,
        "[TEST] Question " + EMAIL, "[TEST] Answer " + PHONE, DAY1, false);
    unshared = insert("UNCLEAR", "[TEST] No attachment", null, null, DAY2, false);
    recent = insert("INCORRECT", "[TEST] Recent", null, null, DAY3, false);
    done = insert("OTHER", "[TEST] Already handled", null, null, DAY4, true);
  }

  @Test
  void defaultOpenQueuePaginatesWithTheTotalOfAllMatches() throws Exception {
    mvc.perform(as(expert, get(ROOT).param("limit", "2")))
        .andExpect(status().isOk()).andExpect(jsonPath("$.meta.total").value(3))
        .andExpect(jsonPath("$.meta.totalPages").value(2))
        .andExpect(jsonPath("$.data[0].id").value(recent.toString()))
        .andExpect(jsonPath("$.data[1].id").value(unshared.toString()));
    mvc.perform(as(expert, get(ROOT).param("limit", "2").param("offset", "2")))
        .andExpect(status().isOk()).andExpect(jsonPath("$.data[0].id").value(shared.toString()));
    mvc.perform(as(expert, get(ROOT).param("status", "RESOLVED")))
        .andExpect(status().isOk()).andExpect(jsonPath("$.meta.total").value(1))
        .andExpect(jsonPath("$.data[0].id").value(done.toString()));
  }

  @Test
  void reasonTimeAndStatusCombineWithInclusiveFromAndExclusiveTo() throws Exception {
    mvc.perform(as(expert, get(ROOT).param("reason", " INCORRECT ").param("from", DAY2.toString()).param("to", DAY4.toString())))
        .andExpect(status().isOk()).andExpect(jsonPath("$.meta.total").value(1))
        .andExpect(jsonPath("$.data[0].id").value(recent.toString()));
    mvc.perform(as(expert, get(ROOT).param("from", "2026-11-21T15:00:00+07:00").param("to", DAY3.toString())))
        .andExpect(status().isOk()).andExpect(jsonPath("$.meta.total").value(1))
        .andExpect(jsonPath("$.data[0].id").value(unshared.toString()));
    UUID literal = insert("[TEST] 50%_ & +", "[TEST] Exact label", null, null, DAY4, false);
    mvc.perform(as(expert, get(ROOT).param("reason", "[TEST] 50%_ & +")))
        .andExpect(status().isOk()).andExpect(jsonPath("$.data[0].id").value(literal.toString()))
        .andExpect(jsonPath("$.meta.total").value(1));
    mvc.perform(as(expert, get(ROOT).param("reason", "' OR 1=1 --")))
        .andExpect(status().isOk()).andExpect(jsonPath("$.meta.total").value(0));
  }

  @Test
  void emptyAndLargeOffsetsHaveConsistentMetadata() throws Exception {
    mvc.perform(as(expert, get(ROOT).param("reason", "[TEST] Missing")))
        .andExpect(status().isOk()).andExpect(jsonPath("$.data").isEmpty())
        .andExpect(jsonPath("$.meta.total").value(0)).andExpect(jsonPath("$.meta.totalPages").value(0));
    mvc.perform(as(expert, get(ROOT).param("offset", "9007199254740991")))
        .andExpect(status().isOk()).andExpect(jsonPath("$.data").isEmpty()).andExpect(jsonPath("$.meta.total").value(3));
  }

  @Test
  void readResponsesMaskContactsAndExposeOnlyTheOptInSnapshot() throws Exception {
    UUID session = UUID.randomUUID();
    db.update("INSERT INTO chat.sessions (id, user_id) VALUES (?, ?)", session, user);
    db.update("INSERT INTO chat.messages (id, session_id, role, content) VALUES (?, ?, 'user', '[TEST] PRIVATE_HISTORY_DO_NOT_SHARE')", UUID.randomUUID(), session);
    JsonNode response = response(as(expert, get(ROOT)), 200);
    assertThat(response.toString()).doesNotContain(EMAIL, PHONE, "PRIVATE_HISTORY_DO_NOT_SHARE", user.toString(), session.toString());
    JsonNode item = find(response, shared);
    assertThat(item.path("note").asText()).contains("[REDACTED_EMAIL]", "[REDACTED_PHONE]");
    assertThat(item.path("sharedQuestion").asText()).contains("[REDACTED_EMAIL]");
    assertThat(item.path("sharedAnswer").asText()).contains("[REDACTED_PHONE]");
    Set<String> fields = new HashSet<>();
    item.fieldNames().forEachRemaining(fields::add);
    assertThat(fields).containsExactlyInAnyOrder("id", "reason", "note", "sharedQuestion", "sharedAnswer", "status", "createdAt", "resolvedAt");
    JsonNode noAttachment = find(response, unshared);
    assertThat(noAttachment.path("sharedQuestion").isNull()).isTrue();
    assertThat(noAttachment.path("sharedAnswer").isNull()).isTrue();
  }

  @Test
  void aContactTypedAsTheReasonIsMaskedWhenListedAndWhenResolved() throws Exception {
    UUID typed = insert("[TEST] Sai, goi " + PHONE + " / " + EMAIL, "", null, null, DAY1, false);

    JsonNode listed = find(response(as(expert, get(ROOT)), 200), typed);
    assertThat(listed.path("reason").asText()).isEqualTo("[TEST] Sai, goi [REDACTED_PHONE] / [REDACTED_EMAIL]");
    JsonNode resolved = response(as(expert, patch(ROOT + "/" + typed).content(RESOLVE)), 200);
    assertThat(resolved.toString()).doesNotContain(PHONE, EMAIL);
  }

  @Test
  void resolutionStoresMaskedActionNoteAndServerActorWithoutChangingTheUserSnapshot() throws Exception {
    String original = db.queryForObject("SELECT note FROM chat.feedback WHERE id = ?", String.class, shared);
    String body = json.createObjectNode().put("status", "RESOLVED")
        .put("note", "\u00a0  [TEST] Checked " + EMAIL + " / " + PHONE + "  \uFEFF").toString();
    JsonNode result = response(as(reviewerOnly, patch(ROOT + "/" + shared)).content(body), 200).path("data");
    assertThat(result.at("/feedback/status").asText()).isEqualTo("RESOLVED");
    assertThat(result.at("/feedback/resolvedAt").asText()).isEqualTo(result.at("/event/createdAt").asText());
    assertThat(result.at("/event/reviewerId").asText()).isEqualTo(reviewerOnly.toString());
    assertThat(result.at("/event/subjectType").asText()).isEqualTo("FEEDBACK");
    assertThat(result.at("/event/decision").asText()).isEqualTo("RESOLVED");
    assertThat(result.at("/event/subjectVersion").isNull()).isTrue();
    assertThat(result.toString()).doesNotContain(EMAIL, PHONE);
    assertThat(result.at("/event/note").asText()).isEqualTo("[TEST] Checked [REDACTED_EMAIL] / [REDACTED_PHONE]");
    assertThat(db.queryForObject("SELECT note FROM chat.feedback WHERE id = ?", String.class, shared)).isEqualTo(original);
    assertThat(db.queryForObject("SELECT note FROM knowledge.review_events WHERE subject_id = ?", String.class, shared))
        .isEqualTo(result.at("/event/note").asText());
    mvc.perform(as(expert, get(ROOT))).andExpect(status().isOk()).andExpect(jsonPath("$.meta.total").value(2));
    JsonNode resolved = response(as(expert, get(ROOT).param("status", "RESOLVED")), 200);
    assertThat(find(resolved, shared).path("note").asText()).contains("[REDACTED_EMAIL]");
  }

  @Test
  void resolutionNeverAddsAnUnsharedQuestionOrAnswer() throws Exception {
    JsonNode result = response(as(expert, patch(ROOT + "/" + unshared)).content(RESOLVE), 200);
    assertThat(result.at("/data/feedback/sharedQuestion").isNull()).isTrue();
    assertThat(result.at("/data/feedback/sharedAnswer").isNull()).isTrue();
  }

  @Test
  void replayCannotChangeTheActionNoteOrCreateAnotherEvent() throws Exception {
    response(as(expert, patch(ROOT + "/" + unshared)).content(RESOLVE), 200);
    mvc.perform(as(expert, patch(ROOT + "/" + unshared)).content(RESOLVE.replace("Reviewed source", "Overwrite")))
        .andExpect(status().isConflict()).andExpect(jsonPath("$.error.code").value("FEEDBACK_ALREADY_RESOLVED"));
    assertThat(events(unshared)).isEqualTo(1);
    assertThat(db.queryForObject("SELECT note FROM knowledge.review_events WHERE subject_id = ?", String.class, unshared))
        .isEqualTo("[TEST] Reviewed source");
    mvc.perform(as(expert, patch(ROOT + "/" + done)).content(RESOLVE)).andExpect(status().isConflict());
    assertThat(events(done)).isZero();
  }

  @Test
  void concurrentReviewersCommitOneResolutionAndOneEvent() throws Exception {
    CountDownLatch start = new CountDownLatch(1);
    try (var executor = Executors.newFixedThreadPool(2)) {
      var first = executor.submit(() -> { start.await(); return mvc.perform(as(expert, patch(ROOT + "/" + unshared)).content(RESOLVE)).andReturn().getResponse().getStatus(); });
      var second = executor.submit(() -> { start.await(); return mvc.perform(as(reviewerOnly, patch(ROOT + "/" + unshared)).content(RESOLVE)).andReturn().getResponse().getStatus(); });
      start.countDown();
      assertThat(List.of(first.get(10, TimeUnit.SECONDS), second.get(10, TimeUnit.SECONDS))).containsExactlyInAnyOrder(200, 409);
    }
    assertThat(events(unshared)).isEqualTo(1);
    assertThat(db.queryForObject("SELECT status FROM chat.feedback WHERE id = ?", String.class, unshared)).isEqualTo("RESOLVED");
  }

  @Test
  void auditStorageFailureRollsBackTheM4StateChange() throws Exception {
    db.execute("ALTER TABLE knowledge.review_events ADD CONSTRAINT test_feedback_audit_failure CHECK (subject_type <> 'FEEDBACK')");
    try {
      response(as(expert, patch(ROOT + "/" + unshared)).content(RESOLVE), 500);
      assertOpenAndNoEvent(unshared);
    } finally { db.execute("ALTER TABLE knowledge.review_events DROP CONSTRAINT test_feedback_audit_failure"); }
  }

  @Test
  void ownerStorageFailureLeavesNoReviewEvent() throws Exception {
    db.execute("ALTER TABLE chat.feedback ADD CONSTRAINT test_feedback_owner_failure CHECK (id <> '" + unshared + "' OR status <> 'RESOLVED')");
    try {
      response(as(expert, patch(ROOT + "/" + unshared)).content(RESOLVE), 500);
      assertOpenAndNoEvent(unshared);
    } finally { db.execute("ALTER TABLE chat.feedback DROP CONSTRAINT test_feedback_owner_failure"); }
  }

  @Test
  void theOwnerWriteBridgeCannotCommitOutsideTheSharedTransaction() {
    assertThatThrownBy(() -> resolution.resolve(unshared, "[TEST] Standalone write"))
        .isInstanceOf(IllegalTransactionStateException.class);
    assertOpenAndNoEvent(unshared);
  }

  @Test
  void invalidBodiesAndForgedMetadataCannotChangeFeedback() throws Exception {
    for (String body : List.of("null", "[]", "{}", "{\"status\":\"RESOLVED\"}", "{\"status\":\"OPEN\",\"note\":\"[TEST]\"}"))
      response(as(expert, patch(ROOT + "/" + unshared)).content(body), 400);
    for (String note : List.of("", " \n\t ", "\u00a0\u2003\uFEFF", "bad\0text", "x".repeat(3001))) {
      String body = json.createObjectNode().put("status", "RESOLVED").put("note", note).toString();
      mvc.perform(as(expert, patch(ROOT + "/" + unshared)).content(body))
          .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("INVALID_FEEDBACK_RESOLUTION"));
    }
    for (String field : List.of("reviewerId", "resolvedAt", "createdAt", "subjectVersion", "sharedQuestion", "userId"))
      response(as(expert, patch(ROOT + "/" + unshared)).content(((com.fasterxml.jackson.databind.node.ObjectNode) json.readTree(RESOLVE)).put(field, "forged").toString()), 400);
    assertOpenAndNoEvent(unshared);
  }

  @Test
  void redactionExpansionCannotCommitAnOversizedAuditNote() throws Exception {
    String note = "a@b.co ".repeat(400);
    assertThat(note.length()).isLessThan(3001);
    String body = json.createObjectNode().put("status", "RESOLVED").put("note", note).toString();
    response(as(expert, patch(ROOT + "/" + unshared)).content(body), 400);
    assertOpenAndNoEvent(unshared);
  }

  @Test
  void invalidQueriesAndIdsReturnSafeErrors() throws Exception {
    for (String query : List.of("status=ALL", "status=", "status=OPEN&status=RESOLVED", "limit=0", "limit=101", "offset=-1", "offset=9007199254740992", "offset=0&offset=1", "from=2026-11-20", "from=not-a-date", "from=0000-01-01T00:00:00Z", "from=2026-02-30T00:00:00Z", "from=2026-11-22T00:00:00Z&to=2026-11-21T00:00:00Z", "from=2026-11-22T00:00:00Z&to=2026-11-22T00:00:00Z", "userId=private", "reason=a&reason=b"))
      response(as(expert, get(ROOT + "?" + query)), 400);
    for (String reason : List.of("x".repeat(201), "bad\0filter", "\n"))
      response(as(expert, get(ROOT).param("reason", reason)), 400);
    for (String id : List.of(UUID.randomUUID().toString(), "bad-id", "1-1-1-1-1"))
      mvc.perform(as(expert, patch(ROOT + "/" + id)).content(RESOLVE))
          .andExpect(status().isNotFound()).andExpect(jsonPath("$.error.code").value("NOT_FOUND"));
  }

  @Test
  void permissionsCsrfAndLiveRevocationProtectBothRoutes() throws Exception {
    mvc.perform(get(ROOT)).andExpect(status().isUnauthorized());
    mvc.perform(patch(ROOT + "/" + unshared).cookie(new Cookie("XSRF-TOKEN", csrf)).header("X-XSRF-TOKEN", csrf)
        .contentType(MediaType.APPLICATION_JSON).content(RESOLVE)).andExpect(status().isUnauthorized());
    for (UUID actor : List.of(user, admin)) {
      response(as(actor, get(ROOT)), 403);
      response(as(actor, patch(ROOT + "/" + unshared)).content(RESOLVE), 403);
    }
    mvc.perform(patch(ROOT + "/" + unshared).cookie(access(expert)).contentType(MediaType.APPLICATION_JSON).content(RESOLVE))
        .andExpect(status().isForbidden()).andExpect(jsonPath("$.error.code").value("CSRF_INVALID"));
    Cookie issuedBeforeRevocation = access(expert);
    db.update("DELETE FROM accounts.user_roles WHERE user_id = ?", expert);
    mvc.perform(get(ROOT).cookie(issuedBeforeRevocation)).andExpect(status().isForbidden());
    assertOpenAndNoEvent(unshared);
  }

  private UUID account(String role) {
    UUID id = UUID.randomUUID();
    db.update("INSERT INTO accounts.users (id, email, display_name) VALUES (?, ?, '[TEST] Reviewer')", id, id + "@example.invalid");
    db.update("INSERT INTO accounts.user_roles (user_id, role) VALUES (?, ?)", id, role);
    return id;
  }
  private UUID insert(String reason, String note, String question, String answer, Instant time, boolean resolved) {
    UUID id = UUID.randomUUID();
    db.update("""
        INSERT INTO chat.feedback (id, reason, note, shared_question, shared_answer, created_at, status, resolved_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """, id, reason, note, question, answer, Timestamp.from(time), resolved ? "RESOLVED" : "OPEN", resolved ? Timestamp.from(time.plusSeconds(60)) : null);
    return id;
  }
  private Cookie access(UUID actor) { return new Cookie("HA_ACCESS", tokens.issue(actor, Instant.now().plusSeconds(600))); }
  private MockHttpServletRequestBuilder as(UUID actor, MockHttpServletRequestBuilder request) {
    return request.cookie(access(actor), new Cookie("XSRF-TOKEN", csrf)).header("X-XSRF-TOKEN", csrf).contentType(MediaType.APPLICATION_JSON);
  }
  private JsonNode response(MockHttpServletRequestBuilder request, int expected) throws Exception {
    return json.readTree(mvc.perform(request).andExpect(status().is(expected)).andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8));
  }
  private JsonNode find(JsonNode response, UUID id) {
    for (JsonNode item : response.path("data")) if (id.toString().equals(item.path("id").asText())) return item;
    throw new AssertionError("Missing synthetic fixture " + id);
  }
  private int events(UUID id) { return db.queryForObject("SELECT count(*) FROM knowledge.review_events WHERE subject_id = ?", Integer.class, id); }
  private void assertOpenAndNoEvent(UUID id) {
    assertThat(events(id)).isZero();
    assertThat(db.queryForMap("SELECT status, resolved_at FROM chat.feedback WHERE id = ?", id))
        .containsEntry("status", "OPEN").containsEntry("resolved_at", null);
  }
}
