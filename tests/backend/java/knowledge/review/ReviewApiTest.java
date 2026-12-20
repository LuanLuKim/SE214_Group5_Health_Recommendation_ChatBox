package knowledge.review;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import accounts.auth.AccessTokenService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import jakarta.servlet.http.Cookie;
import integrations.PythonServiceClient;
import java.sql.Connection;
import java.sql.Statement;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;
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
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import support.TestDatabase;
import system.HealthAssistantApplication;
import knowledge.api.KnowledgeRetriever;
import safety.ApprovedSafetyRule;
import safety.api.SafetyDecision;
import safety.api.SafetyEvaluator;

/** UC-17 through the real security chain, PostgreSQL and transactional module handlers. */
@SpringBootTest(classes = HealthAssistantApplication.class)
@AutoConfigureMockMvc
@ActiveProfiles("postgres")
class ReviewApiTest {
  private static final String ROOT = "/api/v1/knowledge";
  private static final String REVIEWS = ROOT + "/reviews";
  private static final String ARTICLE = """
      {"title":"[TEST] Review article","topic":"Kiểm thử","content":"[TEST] Synthetic content",
       "sourceName":"Synthetic fixture","sourceUrl":"https://example.invalid/article"}
      """;
  private static final String TEMPLATE = """
      {"title":"[TEST] Review template","goal":"SLEEP","activities":[{"id":"test","title":"[TEST] Activity"}],
       "durationDays":7,"applicability":"[TEST] Synthetic scope","advisory":"[TEST] Synthetic advisory",
       "sourceName":"Synthetic fixture","sourceUrl":"https://example.invalid/template"}
      """;
  private static final String RULE = """
      {"name":"[TEST] Review rule","conditions":{"all":["chest_pain"],"any":[]},
       "requiredFields":[],"careLevel":"INSUFFICIENT_INFO","specialtyIds":[],
       "sourceName":"Synthetic fixture","sourceUrl":"https://example.invalid/rule"}
      """;
  @Autowired MockMvc mvc;
  @Autowired JdbcTemplate db;
  @Autowired AccessTokenService tokens;
  @Autowired ObjectMapper json;
  @Autowired SafetyEvaluator safety;
  @Autowired KnowledgeRetriever retriever;
  @MockitoBean(name = "aiService") PythonServiceClient ai;
  UUID expert;
  UUID admin;
  UUID user;
  UUID reviewerOnly;
  String csrf;

  @DynamicPropertySource
  static void database(DynamicPropertyRegistry properties) throws Exception {
    try (Connection connection = TestDatabase.server().getPostgresDatabase().getConnection();
        Statement statement = connection.createStatement()) {
      statement.execute("CREATE DATABASE review_api");
    }
    properties.add("spring.datasource.url", () -> TestDatabase.jdbcUrl("review_api"));
    properties.add("spring.datasource.username", () -> "postgres");
    properties.add("spring.datasource.password", () -> "postgres");
    properties.add("app.data-mode", () -> "postgres");
    properties.add("app.seed-synthetic", () -> "true");
    properties.add("app.accounts.terms-version", () -> "v1");
    properties.add("app.accounts.auth-token.secret", () -> "test-only-auth-token-secret-at-least-32-bytes");
    properties.add("app.rate-limit-per-minute", () -> "10000");
  }

  @BeforeEach
  void setup() throws Exception {
    db.update("DELETE FROM knowledge.review_events");
    db.update("DELETE FROM knowledge.agent_checks");
    db.update("DELETE FROM knowledge.articles");
    db.update("DELETE FROM lifestyle.plans");
    db.update("DELETE FROM lifestyle.templates");
    db.update("DELETE FROM safety.rules");
    db.update("INSERT INTO accounts.roles (role_key, name) VALUES ('REVIEW_ONLY', '[TEST] Review only') ON CONFLICT DO NOTHING");
    db.update("INSERT INTO accounts.role_permissions (role_key, permission_key) VALUES ('REVIEW_ONLY', 'CONTENT_REVIEW') ON CONFLICT DO NOTHING");
    expert = account("CONTENT_EXPERT");
    admin = account("ADMIN");
    user = account("USER");
    reviewerOnly = account("REVIEW_ONLY");
    csrf = mvc.perform(get("/api/v1/csrf")).andReturn().getResponse().getCookie("XSRF-TOKEN").getValue();
  }

  @Test
  void mixedQueueFiltersPaginatesAndReadsDetailsWithoutAuthoringPermission() throws Exception {
    UUID article = pending("ARTICLE");
    UUID template = pending("TEMPLATE");
    UUID rule = pending("RULE");
    for (String table : List.of("knowledge.articles", "lifestyle.templates")) {
      db.update("UPDATE " + table + " SET submitted_at = '2026-12-01T12:00:00Z'");
    }
    db.update("UPDATE safety.rules SET updated_at = '2026-12-01T12:00:00Z'");
    mvc.perform(as(reviewerOnly, get(REVIEWS).param("limit", "2")))
        .andExpect(status().isOk()).andExpect(jsonPath("$.meta.total").value(3))
        .andExpect(jsonPath("$.meta.totalPages").value(2))
        .andExpect(jsonPath("$.data[0].id").value(article.toString()))
        .andExpect(jsonPath("$.data[1].id").value(rule.toString()));
    mvc.perform(as(reviewerOnly, get(REVIEWS).param("limit", "2").param("offset", "2")))
        .andExpect(status().isOk()).andExpect(jsonPath("$.data[0].id").value(template.toString()));
    mvc.perform(as(reviewerOnly, get(REVIEWS).param("subjectType", "RULE")))
        .andExpect(status().isOk()).andExpect(jsonPath("$.meta.total").value(1))
        .andExpect(jsonPath("$.data[0].submittedAt").doesNotExist())
        .andExpect(jsonPath("$.data[0].submittedBy").doesNotExist());
    JsonNode detail = detail("ARTICLE", article, reviewerOnly);
    assertThat(detail.path("content").path("content").asText()).isEqualTo("[TEST] Synthetic content");
    assertThat(detail.path("item").path("version").asText()).matches("[0-9a-f]{64}");
    mvc.perform(as(reviewerOnly, get(ROOT + "/authoring/articles/" + article))).andExpect(status().isForbidden());
  }

  @Test
  void equalIdsAcrossTypesDoNotAllowAReviewTokenToCrossItsOwningModule() throws Exception {
    UUID article = pending("ARTICLE");
    UUID template = pending("TEMPLATE");
    db.update("UPDATE lifestyle.templates SET id = ? WHERE id = ?", article, template);
    ObjectNode articleDecision = decision("ARTICLE", article, "APPROVED", "");
    assertThat(detail("TEMPLATE", article, expert).path("subjectType").asText()).isEqualTo("TEMPLATE");
    mvc.perform(as(expert, post(REVIEWS + "/" + article + "/decision"))
        .content(articleDecision.put("subjectType", "TEMPLATE").toString()))
        .andExpect(status().isConflict()).andExpect(jsonPath("$.error.code").value("REVIEW_SUBJECT_CHANGED"));
    assertThat(events(article)).isZero();
  }

  @Test
  void emptyAndVeryLargeOffsetsHaveConsistentTotalsAndDoNotScanForever() throws Exception {
    mvc.perform(as(expert, get(REVIEWS))).andExpect(status().isOk())
        .andExpect(jsonPath("$.data").isEmpty()).andExpect(jsonPath("$.meta.totalPages").value(0));
    pending("ARTICLE");
    mvc.perform(as(expert, get(REVIEWS).param("offset", "9007199254740991")))
        .andExpect(status().isOk()).andExpect(jsonPath("$.data").isEmpty()).andExpect(jsonPath("$.meta.total").value(1));
  }

  @Test
  void queueCanAdvancePastAnOwningModulesFirstBatch() throws Exception {
    // More than the reader's bounded batch, including UUIDs whose high bit is set.
    db.update("""
        INSERT INTO knowledge.articles (id, title, topic, content, source_name, source_url, review_status, submitted_at)
        SELECT md5(n::text)::uuid, '[TEST] Batch', 'Test', '[TEST]', 'Fixture', 'https://example.invalid',
               'PENDING_REVIEW', '2026-12-01T12:00:00Z'::timestamptz FROM generate_series(1,105) n
        """);
    List<String> expected = db.queryForList("SELECT id::text FROM knowledge.articles ORDER BY id LIMIT 5 OFFSET 100", String.class);
    JsonNode response = response(as(expert, get(REVIEWS).param("offset", "100").param("limit", "5")), 200);
    assertThat(response.at("/meta/total").asInt()).isEqualTo(105);
    List<String> actual = new java.util.ArrayList<>();
    response.path("data").forEach(item -> actual.add(item.path("id").asText()));
    assertThat(actual).isEqualTo(expected);
  }

  @Test
  void approvalPublishesArticleAndRecordsTheAuthenticatedReviewerExactlyOnce() throws Exception {
    UUID id = pending("ARTICLE");
    mvc.perform(get(ROOT + "/articles/" + id)).andExpect(status().isNotFound());
    ObjectNode body = decision("ARTICLE", id, "APPROVED", "");
    JsonNode result = response(as(reviewerOnly, post(REVIEWS + "/" + id + "/decision")).content(body.toString()), 200);
    assertThat(result.at("/data/event/reviewerId").asText()).isEqualTo(reviewerOnly.toString());
    assertThat(result.at("/data/event/subjectVersion").asText()).isEqualTo(body.path("version").asText());
    mvc.perform(get(ROOT + "/articles/" + id)).andExpect(status().isOk())
        .andExpect(jsonPath("$.data.source.verifiedAt").isNotEmpty());
    mvc.perform(as(expert, get(REVIEWS + "/" + id).param("subjectType", "ARTICLE"))).andExpect(status().isNotFound());
    mvc.perform(as(expert, post(REVIEWS + "/" + id + "/decision")).content(body.toString()))
        .andExpect(status().isConflict()).andExpect(jsonPath("$.error.code").value("REVIEW_ALREADY_DECIDED"));
    assertThat(events(id)).isEqualTo(1);
  }

  @Test
  void templatesAndRulesUseTheirOwningHandlersAndReturnedContentStaysPrivate() throws Exception {
    UUID template = pending("TEMPLATE");
    decide("TEMPLATE", template, "APPROVED", "", expert, 200);
    assertThat(db.queryForMap("SELECT review_status, verified_at FROM lifestyle.templates WHERE id = ?", template))
        .containsEntry("review_status", "APPROVED").doesNotContainValue(null);
    UUID rule = pending("RULE");
    decide("RULE", rule, "APPROVED", "", expert, 200);
    assertThat(db.queryForMap("SELECT review_status, is_active, source_verified_at FROM safety.rules WHERE id = ?", rule))
        .containsEntry("review_status", "APPROVED").containsEntry("is_active", true).doesNotContainValue(null);
    UUID article = pending("ARTICLE");
    decide("ARTICLE", article, "RETURNED", "  [TEST] Cần sửa nguồn  ", expert, 200);
    assertThat(db.queryForMap("SELECT review_status, verified_at FROM knowledge.articles WHERE id = ?", article))
        .containsEntry("review_status", "RETURNED").containsEntry("verified_at", null);
    assertThat(db.queryForObject("SELECT note FROM knowledge.review_events WHERE subject_id = ?", String.class, article))
        .isEqualTo("[TEST] Cần sửa nguồn");
    mvc.perform(get(ROOT + "/articles/" + article)).andExpect(status().isNotFound());
    // The author's existing UC-15 path remains usable after a return.
    response(as(expert, patch(ROOT + "/articles/" + article)).content("{\"title\":\"[TEST] Corrected\"}"), 200);
  }

  @Test
  void approvedTemplatesBecomeSelectableInM6WhilePendingAndReturnedTemplatesStayUnavailable() throws Exception {
    acceptHealthData(user);
    UUID approved = pending("TEMPLATE");
    UUID returned = pending("TEMPLATE");
    mvc.perform(as(user, get("/api/v1/lifestyle/templates")))
        .andExpect(status().isOk()).andExpect(jsonPath("$.data.templates").isEmpty());
    response(as(user, put("/api/v1/lifestyle/plan")).content("{\"templateId\":\"" + approved + "\"}"), 404);
    assertThat(db.queryForObject("SELECT count(*) FROM lifestyle.plans WHERE user_id = ?", Integer.class, user)).isZero();

    decide("TEMPLATE", approved, "APPROVED", "[TEST] Accepted source", expert, 200);
    decide("TEMPLATE", returned, "RETURNED", "[TEST] Revise applicability", expert, 200);

    mvc.perform(as(user, get("/api/v1/lifestyle/templates")))
        .andExpect(status().isOk()).andExpect(jsonPath("$.data.templates.length()").value(1))
        .andExpect(jsonPath("$.data.templates[0].id").value(approved.toString()));
    mvc.perform(as(user, get("/api/v1/lifestyle/templates/" + approved))).andExpect(status().isOk());
    response(as(user, put("/api/v1/lifestyle/plan")).content("{\"templateId\":\"" + approved + "\"}"), 200);
    response(as(user, put("/api/v1/lifestyle/plan")).content("{\"templateId\":\"" + returned + "\"}"), 404);
    assertThat(db.queryForList("SELECT template_id FROM lifestyle.plans WHERE user_id = ? AND ended_at IS NULL", UUID.class, user))
        .containsExactly(approved);
  }

  @Test
  void expertCanProbeFactsButCannotSupplyRulesOrActivateDrafts() throws Exception {
    String url = "/api/v1/safety/evaluate";
    String facts = "{\"facts\":[\"chest_pain\"]}";
    pending("RULE");
    response(as(user, post(url)).content(facts), 403);
    response(as(expert, post(url)).content("{\"facts\":[\"bogus\"]}"), 400);
    response(as(expert, post(url)).content("{\"facts\":[]}"), 400);
    response(as(expert, post(url)).content("{\"facts\":[\"chest_pain\"],\"rules\":[]}"), 400);
    assertThat(response(as(expert, post(url)).content(facts), 200)
        .path("data").path("status").asText()).isEqualTo("UNAVAILABLE");
    verify(ai, never()).post(eq("/v1/safety/evaluate"), any(), eq(JsonNode.class));
  }

  @Test
  @SuppressWarnings("unchecked")
  void onlyApprovedRulesReachTheSafetyGateWithTheirVerifiedSource() throws Exception {
    UUID approved = pending("RULE");
    UUID returned = pending("RULE");
    when(ai.configured()).thenReturn(true);
    assertThat(safety.evaluateFacts("[TEST] Explicit fixture fact", Set.of("chest_pain")).status())
        .isEqualTo(SafetyDecision.Status.UNAVAILABLE);
    verify(ai, never()).post(eq("/v1/safety/evaluate"), any(), eq(JsonNode.class));
    decide("RULE", approved, "APPROVED", "[TEST] Reviewed fixture", expert, 200);
    decide("RULE", returned, "RETURNED", "[TEST] Needs source correction", expert, 200);

    AtomicReference<List<ApprovedSafetyRule>> offered = new AtomicReference<>();
    when(ai.post(eq("/v1/safety/evaluate"), any(), eq(JsonNode.class))).thenAnswer(call -> {
      Map<String, Object> payload = call.getArgument(1);
      List<ApprovedSafetyRule> rules = (List<ApprovedSafetyRule>) payload.get("rules");
      offered.set(rules);
      return json.valueToTree(Map.of("data", Map.of("status", "EVALUATED", "careLevel", "INSUFFICIENT_INFO",
          "matchedRuleIds", List.of(approved.toString()), "missingFields", List.of(), "specialtyIds", List.of(),
          "sources", List.of(rules.getFirst().source()))));
    });
    SafetyDecision result = safety.evaluateFacts("[TEST] Explicit fixture fact", Set.of("chest_pain"));
    assertThat(result.status()).isEqualTo(SafetyDecision.Status.EVALUATED);
    assertThat(result.matchedRuleIds()).containsExactly(approved.toString());
    assertThat(response(as(expert, post("/api/v1/safety/evaluate"))
        .content("{\"facts\":[\"chest_pain\"]}"), 200).path("data")
        .path("matchedRuleIds").get(0).asText()).isEqualTo(approved.toString());
    assertThat(offered.get()).extracting(ApprovedSafetyRule::id).containsExactly(approved.toString());
    assertThat(offered.get().getFirst().source().url()).isEqualTo("https://example.invalid/rule");
    assertThat(Instant.parse(offered.get().getFirst().source().verifiedAt())).isNotNull();
  }

  @Test
  void passingAManualAgentCheckDoesNotPublishAnyPendingContent() throws Exception {
    UUID article = pending("ARTICLE");
    UUID template = pending("TEMPLATE");
    UUID rule = pending("RULE");
    UUID chunk = UUID.randomUUID();
    db.update("""
        INSERT INTO knowledge.chunks (id, article_id, chunk_key, text, language, text_sha256, source_url, fetched_at)
        VALUES (?, ?, ?, '[TEST] Pending passage', 'vi', ?, 'https://example.invalid/chunk', now())
        """, chunk, article, chunk.toString(), "a".repeat(64));
    String body = json.createObjectNode().put("question", "[TEST] Synthetic workflow case")
        .put("answer", "[TEST] Supplied API fixture, not a model-generated answer")
        .put("verdict", "PASS").put("note", "[TEST] Persistence acceptance only").toString();

    JsonNode check = response(as(reviewerOnly, post(ROOT + "/agent-checks")).content(body), 201).path("data");

    assertThat(check.path("reviewerId").asText()).isEqualTo(reviewerOnly.toString());
    assertThat(Instant.parse(check.path("reviewedAt").asText())).isNotNull();
    mvc.perform(as(reviewerOnly, get(REVIEWS))).andExpect(status().isOk()).andExpect(jsonPath("$.meta.total").value(4));
    mvc.perform(get(ROOT + "/articles/" + article)).andExpect(status().isNotFound());
    assertThat(retriever.retrieve("Pending passage", 20)).isEmpty();
    assertThat(db.queryForObject("SELECT review_status FROM lifestyle.templates WHERE id = ?", String.class, template))
        .isEqualTo("PENDING_REVIEW");
    assertThat(db.queryForObject("SELECT is_active FROM safety.rules WHERE id = ?", Boolean.class, rule)).isFalse();
    assertThat(db.queryForObject("SELECT rag_eligible FROM knowledge.chunks WHERE id = ?", Boolean.class, chunk)).isFalse();
    assertThat(db.queryForObject("SELECT count(*) FROM knowledge.review_events", Integer.class)).isZero();
  }

  @Test
  void changedHiddenFieldsAndSubMillisecondTimesInvalidateTheSnapshot() throws Exception {
    UUID id = pending("ARTICLE");
    db.update("UPDATE knowledge.articles SET updated_at = '2026-12-01T12:00:00.123100Z' WHERE id = ?", id);
    ObjectNode old = decision("ARTICLE", id, "APPROVED", "");
    String visibleTime = detail("ARTICLE", id, expert).at("/item/updatedAt").asText();
    db.update("UPDATE knowledge.articles SET updated_at = updated_at + interval '1 microsecond' WHERE id = ?", id);
    assertThat(detail("ARTICLE", id, expert).at("/item/updatedAt").asText()).isEqualTo(visibleTime);
    assertChanged(id, old);
    ObjectNode newer = decision("ARTICLE", id, "APPROVED", "");
    db.update("UPDATE knowledge.articles SET copyright_notes = '[TEST] Changed source rights' WHERE id = ?", id);
    assertChanged(id, newer);
    assertThat(events(id)).isZero();
  }

  @Test
  void returningAndResubmittingCannotReuseAnEarlierDecisionToken() throws Exception {
    UUID id = pending("ARTICLE");
    ObjectNode old = decision("ARTICLE", id, "APPROVED", "");
    decide("ARTICLE", id, "RETURNED", "[TEST] Revise", expert, 200);
    response(as(expert, post(ROOT + "/articles/" + id + "/submit")), 200);
    assertChanged(id, old);
    assertThat(events(id)).isEqualTo(1);
  }

  @Test
  void simultaneousDecisionsCommitOneEventAndOneStateChange() throws Exception {
    UUID id = pending("ARTICLE");
    String body = decision("ARTICLE", id, "APPROVED", "").toString();
    CountDownLatch start = new CountDownLatch(1);
    try (var executor = Executors.newFixedThreadPool(2)) {
      var first = executor.submit(() -> { start.await(); return mvc.perform(as(expert, post(REVIEWS + "/" + id + "/decision")).content(body)).andReturn().getResponse().getStatus(); });
      var second = executor.submit(() -> { start.await(); return mvc.perform(as(reviewerOnly, post(REVIEWS + "/" + id + "/decision")).content(body)).andReturn().getResponse().getStatus(); });
      start.countDown();
      assertThat(List.of(first.get(10, TimeUnit.SECONDS), second.get(10, TimeUnit.SECONDS))).containsExactlyInAnyOrder(200, 409);
    }
    assertThat(events(id)).isEqualTo(1);
  }

  @Test
  void failedOwnerWriteRollsBackTheReviewEventAndPreservesPendingState() throws Exception {
    UUID id = pending("ARTICLE");
    ObjectNode body = decision("ARTICLE", id, "APPROVED", "");
    db.execute("ALTER TABLE knowledge.articles ADD CONSTRAINT test_review_write_failure CHECK (id <> '" + id + "' OR review_status <> 'APPROVED')");
    try {
      response(as(expert, post(REVIEWS + "/" + id + "/decision")).content(body.toString()), 500);
      assertThat(events(id)).isZero();
      assertThat(db.queryForObject("SELECT review_status FROM knowledge.articles WHERE id = ?", String.class, id)).isEqualTo("PENDING_REVIEW");
    } finally { db.execute("ALTER TABLE knowledge.articles DROP CONSTRAINT test_review_write_failure"); }
  }

  @Test
  void invalidStoredContentCannotBePublishedAndMalformedActivitiesAreNotSilentlyRepaired() throws Exception {
    UUID article = pending("ARTICLE");
    db.update("UPDATE knowledge.articles SET source_url = '' WHERE id = ?", article);
    decide("ARTICLE", article, "APPROVED", "", expert, 400);
    assertThat(events(article)).isZero();
    UUID template = pending("TEMPLATE");
    db.update("UPDATE lifestyle.templates SET activities = '[{\"id\":\"test\",\"title\":\"[TEST]\"},null]'::jsonb WHERE id = ?", template);
    decide("TEMPLATE", template, "APPROVED", "", expert, 400);
    assertThat(events(template)).isZero();
    // Invalid content can still be returned for its author to fix.
    decide("TEMPLATE", template, "RETURNED", "[TEST] Invalid stored activities", expert, 200);
  }

  @Test
  void validationRejectsForgedActorsMissingReasonsAndUnsupportedTypesBeforeWritingEvents() throws Exception {
    UUID id = pending("ARTICLE");
    ObjectNode valid = decision("ARTICLE", id, "APPROVED", "");
    for (String field : List.of("reviewerId", "createdAt", "reviewStatus")) {
      response(as(expert, post(REVIEWS + "/" + id + "/decision")).content(valid.deepCopy().put(field, "forged").toString()), 400);
    }
    for (String body : List.of("null", "[]", "{}", "{\"note\":\"x\"}"))
      response(as(expert, post(REVIEWS + "/" + id + "/decision")).content(body), 400);
    for (ObjectNode body : List.of(valid.deepCopy().put("decision", "RETURNED").put("note", " \n "),
        valid.deepCopy().put("decision", "RETURNED").put("note", "\u00a0\u2003\uFEFF"),
        valid.deepCopy().put("note", "x".repeat(3001)), valid.deepCopy().put("version", "bad"),
        valid.deepCopy().put("subjectType", "FEEDBACK"), valid.deepCopy().put("subjectType", "DOCUMENT"),
        valid.deepCopy().put("note", "bad\0text")))
      response(as(expert, post(REVIEWS + "/" + id + "/decision")).content(body.toString()), 400);
    assertThat(events(id)).isZero();
  }

  @Test
  void queryValidationAndMissingSubjectsReturnSafeErrors() throws Exception {
    for (String query : List.of("subjectType=FEEDBACK", "subjectType=ARTICLE&subjectType=RULE", "limit=0", "limit=101", "offset=-1", "offset=9007199254740992", "offset=0&offset=1", "unknown=value"))
      mvc.perform(as(expert, get(REVIEWS + "?" + query))).andExpect(status().isBadRequest());
    UUID id = UUID.randomUUID();
    mvc.perform(as(expert, get(REVIEWS + "/" + id))).andExpect(status().isBadRequest());
    mvc.perform(as(expert, get(REVIEWS + "/" + id).param("subjectType", "ARTICLE"))).andExpect(status().isNotFound());
    mvc.perform(as(expert, get(REVIEWS + "/bad-id").param("subjectType", "ARTICLE"))).andExpect(status().isNotFound());
  }

  @Test
  void privateReadsAndWritesRequireReviewPermissionAndWritesNeedCsrf() throws Exception {
    UUID id = pending("ARTICLE");
    String body = decision("ARTICLE", id, "APPROVED", "").toString();
    mvc.perform(get(REVIEWS)).andExpect(status().isUnauthorized());
    mvc.perform(get(REVIEWS + "/" + id).param("subjectType", "ARTICLE")).andExpect(status().isUnauthorized());
    for (UUID actor : List.of(user, admin)) {
      mvc.perform(as(actor, get(REVIEWS))).andExpect(status().isForbidden());
      mvc.perform(as(actor, get(REVIEWS + "/" + id).param("subjectType", "ARTICLE"))).andExpect(status().isForbidden());
      response(as(actor, post(REVIEWS + "/" + id + "/decision")).content(body), 403);
    }
    mvc.perform(post(REVIEWS + "/" + id + "/decision").cookie(access(expert))
        .contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isForbidden());
    db.update("DELETE FROM accounts.user_roles WHERE user_id = ?", expert);
    mvc.perform(as(expert, get(REVIEWS))).andExpect(status().isForbidden());
    assertThat(events(id)).isZero();
  }

  private void acceptHealthData(UUID actor) {
    db.update("""
        INSERT INTO accounts.consents
          (user_id, terms_version, adult_confirmed, accepted_at, health_data_processing_accepted, non_diagnostic_acknowledged)
        VALUES (?, 'v1', true, now(), true, true)
        """, actor);
  }

  private UUID account(String role) {
    UUID id = UUID.randomUUID();
    db.update("INSERT INTO accounts.users (id, email, display_name) VALUES (?, ?, '[TEST] Reviewer')", id, id + "@example.invalid");
    db.update("INSERT INTO accounts.user_roles (user_id, role) VALUES (?, ?)", id, role);
    return id;
  }
  private Cookie access(UUID actor) { return new Cookie("HA_ACCESS", tokens.issue(actor, Instant.now().plusSeconds(600))); }
  private MockHttpServletRequestBuilder as(UUID actor, MockHttpServletRequestBuilder request) {
    return request.cookie(access(actor), new Cookie("XSRF-TOKEN", csrf)).header("X-XSRF-TOKEN", csrf).contentType(MediaType.APPLICATION_JSON);
  }
  private JsonNode response(MockHttpServletRequestBuilder request, int expected) throws Exception {
    return json.readTree(mvc.perform(request).andExpect(status().is(expected)).andReturn().getResponse().getContentAsString());
  }
  private UUID pending(String type) throws Exception {
    String path = switch (type) { case "ARTICLE" -> ROOT + "/articles"; case "TEMPLATE" -> ROOT + "/templates"; default -> "/api/v1/safety/rules"; };
    String body = switch (type) { case "ARTICLE" -> ARTICLE; case "TEMPLATE" -> TEMPLATE; default -> RULE; };
    UUID id = UUID.fromString(response(as(expert, post(path)).content(body), 201).at("/data/id").asText());
    response(as(expert, post(path + "/" + id + "/submit")), 200);
    return id;
  }
  private JsonNode detail(String type, UUID id, UUID actor) throws Exception {
    return response(as(actor, get(REVIEWS + "/" + id).param("subjectType", type)), 200).path("data");
  }
  private ObjectNode decision(String type, UUID id, String outcome, String note) throws Exception {
    return json.createObjectNode().put("subjectType", type).put("decision", outcome)
        .put("version", detail(type, id, expert).at("/item/version").asText()).put("note", note);
  }
  private void decide(String type, UUID id, String outcome, String note, UUID actor, int expected) throws Exception {
    response(as(actor, post(REVIEWS + "/" + id + "/decision")).content(decision(type, id, outcome, note).toString()), expected);
  }
  private int events(UUID id) { return db.queryForObject("SELECT count(*) FROM knowledge.review_events WHERE subject_id = ?", Integer.class, id); }
  private void assertChanged(UUID id, ObjectNode body) throws Exception {
    mvc.perform(as(expert, post(REVIEWS + "/" + id + "/decision")).content(body.toString()))
        .andExpect(status().isConflict()).andExpect(jsonPath("$.error.code").value("REVIEW_SUBJECT_CHANGED"));
  }
}
