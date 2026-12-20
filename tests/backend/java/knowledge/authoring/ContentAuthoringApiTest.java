package knowledge.authoring;

import system.HealthAssistantApplication;
import static org.assertj.core.api.Assertions.assertThat;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.Cookie;
import java.sql.Connection;
import java.sql.Statement;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import accounts.auth.AccessTokenService;
import support.TestDatabase;

/** UC-15 over HTTP: permission CONTENT_MANAGE, status codes, the editor taken from the access token. */
@SpringBootTest(classes = HealthAssistantApplication.class)
@AutoConfigureMockMvc
@ActiveProfiles("postgres")
class ContentAuthoringApiTest {
  static final String ROOT = "/api/v1/knowledge";
  static final String ARTICLE = """
      {"title":"[TEST] Bài nháp","topic":"Kiểm thử","content":"Văn bản giả lập.",
       "sourceName":"Synthetic fixture","sourceUrl":"https://example.invalid/article"}""";
  static final String TEMPLATE = """
      {"title":"[TEST] Mẫu","goal":"SLEEP","activities":[{"id":"demo","title":"Hoạt động giả lập"}],
       "durationDays":7,"applicability":"Kiểm thử.","advisory":"Hỏi ý kiến nhân viên y tế.",
       "sourceName":"Synthetic fixture","sourceUrl":"https://example.invalid/template"}""";

  @Autowired MockMvc mvc;
  @Autowired JdbcTemplate jdbc;
  @Autowired AccessTokenService tokens;
  @Autowired ObjectMapper json;

  UUID expert;
  UUID admin;
  UUID dualRole;
  UUID user;
  String csrf;

  @DynamicPropertySource
  static void database(DynamicPropertyRegistry registry) throws Exception {
    try (Connection c = TestDatabase.server().getPostgresDatabase().getConnection();
        Statement s = c.createStatement()) {
      s.execute("CREATE DATABASE content_authoring");
    }
    registry.add("spring.datasource.url", () -> TestDatabase.jdbcUrl("content_authoring"));
    registry.add("spring.datasource.username", () -> "postgres");
    registry.add("spring.datasource.password", () -> "postgres");
    registry.add("app.data-mode", () -> "postgres");
    registry.add("app.seed-synthetic", () -> "true");
    registry.add("app.accounts.terms-version", () -> "v1");
    registry.add("app.accounts.auth-token.secret", () -> "test-only-auth-token-secret-at-least-32-bytes");
    registry.add("app.rate-limit-per-minute", () -> "10000");
  }

  UUID account(String role) {
    UUID id = UUID.randomUUID();
    jdbc.update("INSERT INTO accounts.users (id, email, display_name) VALUES (?, ?, 'Synthetic editor')",
        id, id + "@example.invalid");
    jdbc.update("INSERT INTO accounts.user_roles (user_id, role) VALUES (?, ?)", id, role);
    return id;
  }

  @BeforeEach
  void accounts() throws Exception {
    expert = account("CONTENT_EXPERT");
    admin = account("ADMIN");
    dualRole = account("ADMIN");
    jdbc.update("INSERT INTO accounts.user_roles (user_id, role) VALUES (?, 'CONTENT_EXPERT')", dualRole);
    user = account("USER");
    csrf = mvc.perform(get("/api/v1/csrf")).andReturn().getResponse().getCookie("XSRF-TOKEN").getValue();
  }

  MockHttpServletRequestBuilder as(UUID account, MockHttpServletRequestBuilder request) {
    Cookie access = new Cookie("HA_ACCESS", tokens.issue(account, Instant.now().plus(10, ChronoUnit.MINUTES)));
    return request.cookie(access, new Cookie("XSRF-TOKEN", csrf)).header("X-XSRF-TOKEN", csrf)
        .contentType(MediaType.APPLICATION_JSON);
  }

  String id(String response) throws Exception {
    return json.readTree(response).at("/data/id").asText();
  }

  @Test
  void articleLifecycleOverHttp() throws Exception {
    String created = mvc.perform(as(expert, post(ROOT + "/articles")).content(ARTICLE))
        .andExpect(status().isCreated())
        .andExpect(jsonPath("$.data.reviewStatus").value("DRAFT"))
        .andExpect(jsonPath("$.data.verifiedAt").doesNotExist())
        .andExpect(jsonPath("$.data.createdBy").value(expert.toString()))
        .andReturn().getResponse().getContentAsString();
    String id = id(created);
    mvc.perform(as(dualRole, get(ROOT + "/authoring/articles/" + id)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.content").value("Văn bản giả lập."));
    mvc.perform(as(dualRole, get(ROOT + "/authoring/articles")))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.meta.total").isNumber());
    mvc.perform(as(dualRole, patch(ROOT + "/articles/" + id)).content("{\"title\":\"[TEST] Đã sửa\"}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.updatedBy").value(dualRole.toString()))
        .andExpect(jsonPath("$.data.revision").value(2));
    // a draft is not public
    mvc.perform(get(ROOT + "/articles/" + id)).andExpect(status().isNotFound());
    mvc.perform(as(expert, post(ROOT + "/articles/" + id + "/submit")).content("{\"reviewStatus\":\"APPROVED\"}"))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.error.code").value("INVALID_INPUT"));
    mvc.perform(as(expert, post(ROOT + "/articles/" + id + "/submit")))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.reviewStatus").value("PENDING_REVIEW"))
        .andExpect(jsonPath("$.data.submittedBy").value(expert.toString()));
    mvc.perform(as(expert, delete(ROOT + "/articles/" + id)))
        .andExpect(status().isConflict())
        .andExpect(jsonPath("$.error.code").value("CONTENT_NOT_EDITABLE"));

    String other = id(mvc.perform(as(expert, post(ROOT + "/articles")).content(ARTICLE)).andReturn().getResponse()
        .getContentAsString());
    mvc.perform(as(expert, delete(ROOT + "/articles/" + other)))
        .andExpect(status().isNoContent())
        .andExpect(content().string(""));
    for (String bad : List.of("not-a-uuid", "00000000-0000-4000-8000-999999999999")) {
      mvc.perform(as(expert, get(ROOT + "/authoring/articles/" + bad)))
          .andExpect(status().isNotFound())
          .andExpect(jsonPath("$.error.code").value("NOT_FOUND"));
    }
    mvc.perform(as(expert, post(ROOT + "/articles")).content("{\"title\":\"x\",\"reviewStatus\":\"APPROVED\"}"))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.error.code").value("INVALID_INPUT"));
  }

  @Test
  void templateLifecycleOverHttp() throws Exception {
    String id = id(mvc.perform(as(dualRole, post(ROOT + "/templates")).content(TEMPLATE))
        .andExpect(status().isCreated())
        .andExpect(jsonPath("$.data.activities[0].id").value("demo"))
        .andExpect(jsonPath("$.data.createdBy").value(dualRole.toString()))
        .andReturn().getResponse().getContentAsString());
    mvc.perform(as(expert, patch(ROOT + "/templates/" + id)).content("{\"goal\":\"RUN\"}"))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.error.code").value("INVALID_INPUT"));
    mvc.perform(as(expert, post(ROOT + "/templates/" + id + "/submit")).content("{}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.reviewStatus").value("PENDING_REVIEW"));
    // the synthetic seed template is used by a seeded plan
    mvc.perform(as(expert, delete(ROOT + "/templates/00000000-0000-4000-8000-000000000050")))
        .andExpect(status().isConflict())
        .andExpect(jsonPath("$.error.code").value("TEMPLATE_IN_USE"));
  }

  @Test
  void onlyContentManagersReachAuthoring() throws Exception {
    List<Object[]> routes = List.of(
        new Object[] {HttpMethod.GET, "/authoring/articles"},
        new Object[] {HttpMethod.GET, "/authoring/templates/00000000-0000-4000-8000-999999999999"},
        new Object[] {HttpMethod.POST, "/articles"},
        new Object[] {HttpMethod.PATCH, "/templates/00000000-0000-4000-8000-999999999999"},
        new Object[] {HttpMethod.DELETE, "/articles/00000000-0000-4000-8000-999999999999"},
        new Object[] {HttpMethod.POST, "/templates/00000000-0000-4000-8000-999999999999/submit"});
    for (Object[] route : routes) {
      for (UUID actor : List.of(user, admin)) {
        mvc.perform(as(actor, request((HttpMethod) route[0], ROOT + route[1])).content("{}"))
            .andExpect(status().isForbidden())
            .andExpect(jsonPath("$.error.code").value("ACCESS_DENIED"));
      }
      mvc.perform(request((HttpMethod) route[0], ROOT + route[1])
              .header("X-User-ID", admin.toString())
              .header("X-Role", "ADMIN")
              .cookie(new Cookie("XSRF-TOKEN", csrf))
              .header("X-XSRF-TOKEN", csrf))
          .andExpect(status().isUnauthorized())
          .andExpect(jsonPath("$.error.code").value("SESSION_INVALID"));
    }
  }

  String approvedArticle() throws Exception {
    String articleId = id(mvc.perform(as(expert, post(ROOT + "/articles")).content(ARTICLE))
        .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString());
    jdbc.update("UPDATE knowledge.articles SET review_status='APPROVED', verified_at=now(), submitted_at=now(), submitted_by=? WHERE id=?",
        expert, UUID.fromString(articleId));
    return articleId;
  }

  @Test
  void approvedArticleReadsAndRejectedPatchesNeverWithdrawThePublishedArticle() throws Exception {
    String articleId = approvedArticle();
    var before = jdbc.queryForMap("SELECT * FROM knowledge.articles WHERE id=?", UUID.fromString(articleId));
    mvc.perform(as(expert, get(ROOT + "/authoring/articles/" + articleId))).andExpect(status().isOk());
    for (String body : List.of("{}", "{\"sourceUrl\":\"\"}", "{\"reviewStatus\":\"DRAFT\"}", "{\"revision\":2}", "{\"verifiedAt\":null}")) {
      mvc.perform(as(expert, patch(ROOT + "/articles/" + articleId)).content(body))
          .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("INVALID_INPUT"));
    }
    mvc.perform(as(user, patch(ROOT + "/articles/" + articleId)).content("{\"title\":\"[TEST] Denied\"}"))
        .andExpect(status().isForbidden()).andExpect(jsonPath("$.error.code").value("ACCESS_DENIED"));
    mvc.perform(patch(ROOT + "/articles/" + articleId)
            .cookie(new Cookie("XSRF-TOKEN", csrf)).header("X-XSRF-TOKEN", csrf)
            .contentType(MediaType.APPLICATION_JSON).content("{\"title\":\"[TEST] Anonymous\"}"))
        .andExpect(status().isUnauthorized());
    Cookie access = new Cookie("HA_ACCESS", tokens.issue(expert, Instant.now().plusSeconds(600)));
    mvc.perform(patch(ROOT + "/articles/" + articleId).cookie(access).contentType(MediaType.APPLICATION_JSON)
            .content("{\"title\":\"[TEST] Missing CSRF\"}"))
        .andExpect(status().isForbidden()).andExpect(jsonPath("$.error.code").value("CSRF_INVALID"));
    mvc.perform(patch(ROOT + "/articles/" + articleId).cookie(access, new Cookie("XSRF-TOKEN", csrf))
            .header("X-XSRF-TOKEN", "wrong-token").contentType(MediaType.APPLICATION_JSON)
            .content("{\"title\":\"[TEST] Wrong CSRF\"}"))
        .andExpect(status().isForbidden()).andExpect(jsonPath("$.error.code").value("CSRF_INVALID"));
    assertThat(jdbc.queryForMap("SELECT * FROM knowledge.articles WHERE id=?", UUID.fromString(articleId))).isEqualTo(before);
    mvc.perform(get(ROOT + "/articles/" + articleId)).andExpect(status().isOk());
  }

  @Test
  void approvedArticlePatchIsAllowedForManagersButNeverUnlocksDeleteSubmitOrApprovedTemplates() throws Exception {
    for (UUID actor : List.of(expert, dualRole)) {
      String articleId = approvedArticle();
      mvc.perform(as(actor, delete(ROOT + "/articles/" + articleId)))
          .andExpect(status().isConflict()).andExpect(jsonPath("$.error.code").value("CONTENT_NOT_EDITABLE"));
      mvc.perform(as(actor, post(ROOT + "/articles/" + articleId + "/submit")).content("{}"))
          .andExpect(status().isConflict()).andExpect(jsonPath("$.error.code").value("CONTENT_NOT_SUBMITTABLE"));
      mvc.perform(as(actor, patch(ROOT + "/articles/" + articleId)).content("{\"content\":\"[TEST] Edited approved article\"}"))
          .andExpect(status().isOk()).andExpect(jsonPath("$.data.id").value(articleId))
          .andExpect(jsonPath("$.data.reviewStatus").value("DRAFT"))
          .andExpect(jsonPath("$.data.revision").value(2)).andExpect(jsonPath("$.data.updatedBy").value(actor.toString()))
          .andExpect(jsonPath("$.data.createdBy").value(expert.toString()))
          .andExpect(jsonPath("$.data.verifiedAt").doesNotExist())
          .andExpect(jsonPath("$.data.submittedAt").doesNotExist()).andExpect(jsonPath("$.data.submittedBy").doesNotExist());
      mvc.perform(get(ROOT + "/articles/" + articleId)).andExpect(status().isNotFound());
      for (String state : List.of("PENDING_REVIEW", "RETIRED")) {
        jdbc.update("UPDATE knowledge.articles SET review_status=? WHERE id=?", state, UUID.fromString(articleId));
        mvc.perform(as(actor, patch(ROOT + "/articles/" + articleId)).content("{\"title\":\"[TEST] Blocked\"}"))
            .andExpect(status().isConflict()).andExpect(jsonPath("$.error.code").value("CONTENT_NOT_EDITABLE"));
      }
    }
    String templateId = id(mvc.perform(as(expert, post(ROOT + "/templates")).content(TEMPLATE))
        .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString());
    jdbc.update("UPDATE lifestyle.templates SET review_status='APPROVED', verified_at=now() WHERE id=?", UUID.fromString(templateId));
    mvc.perform(as(expert, patch(ROOT + "/templates/" + templateId)).content("{\"title\":\"[TEST] Blocked\"}"))
        .andExpect(status().isConflict()).andExpect(jsonPath("$.error.code").value("CONTENT_NOT_EDITABLE"));
  }

  @Test
  void chunkStorageFailureReturnsServerErrorAndKeepsThePublicArticle() throws Exception {
    String articleId = approvedArticle();
    UUID chunk = UUID.randomUUID();
    jdbc.update("""
        INSERT INTO knowledge.chunks(id,article_id,chunk_key,text,language,text_sha256,source_url,fetched_at,review_status,rag_eligible)
        VALUES (?,?,?,'[TEST] Old chunk','vi',repeat('0',64),'https://example.invalid',now(),'APPROVED',true)
        """, chunk, UUID.fromString(articleId), chunk.toString());
    jdbc.execute("""
        CREATE FUNCTION knowledge.fail_uc45_chunk() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN RAISE EXCEPTION '[TEST] Storage failure'; END $$
        """);
    jdbc.execute("CREATE TRIGGER fail_uc45_chunk BEFORE UPDATE ON knowledge.chunks FOR EACH ROW EXECUTE FUNCTION knowledge.fail_uc45_chunk()");
    var before = jdbc.queryForMap("SELECT * FROM knowledge.articles WHERE id=?", UUID.fromString(articleId));
    try {
      mvc.perform(as(expert, patch(ROOT + "/articles/" + articleId)).content("{\"title\":\"[TEST] Not saved\"}"))
          .andExpect(status().isInternalServerError());
      assertThat(jdbc.queryForMap("SELECT * FROM knowledge.articles WHERE id=?", UUID.fromString(articleId))).isEqualTo(before);
      assertThat(jdbc.queryForObject("SELECT rag_eligible FROM knowledge.chunks WHERE id=?", Boolean.class, chunk)).isTrue();
      mvc.perform(get(ROOT + "/articles/" + articleId)).andExpect(status().isOk());
    } finally {
      jdbc.execute("DROP TRIGGER fail_uc45_chunk ON knowledge.chunks");
      jdbc.execute("DROP FUNCTION knowledge.fail_uc45_chunk()");
    }
  }
}
