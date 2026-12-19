package system;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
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
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.annotation.Transactional;
import accounts.auth.AccessTokenService;
import safety.InitialRuleImport;
import safety.RuleRepository;
import safety.RuleReviewRepository;
import shared.domain.ReviewStatus;
import support.TestDatabase;

/**
 * DATA_MODE=postgres end to end: Flyway runs database/migrations on startup, the synthetic seed
 * runs, and public search only returns APPROVED, verified content.
 */
@SpringBootTest(classes = HealthAssistantApplication.class)
@AutoConfigureMockMvc
@ActiveProfiles("postgres")
class PostgresModeTest {
  @Autowired MockMvc mvc;
  @Autowired JdbcTemplate jdbc;
  @Autowired AccessTokenService tokens;
  @Autowired InitialRuleImport initialRuleImport;
  @Autowired RuleRepository rules;

  private Cookie adminAccess;
  private String csrf;

  @DynamicPropertySource
  static void database(DynamicPropertyRegistry registry) throws Exception {
    try (Connection c = TestDatabase.server().getPostgresDatabase().getConnection();
        Statement s = c.createStatement()) {
      s.execute("CREATE DATABASE postgres_mode");
    }
    registry.add("spring.datasource.url", () -> TestDatabase.jdbcUrl("postgres_mode"));
    registry.add("spring.datasource.username", () -> "postgres");
    registry.add("spring.datasource.password", () -> "postgres");
    registry.add("app.data-mode", () -> "postgres");
    registry.add("app.seed-synthetic", () -> "true");
    registry.add("app.accounts.terms-version", () -> "v1");
    registry.add("app.accounts.auth-token.secret", () -> "test-only-auth-token-secret-at-least-32-bytes");
    registry.add("app.accounts.admin.bootstrap-enabled", () -> "true");
    registry.add("app.accounts.admin.email", () -> "admin@health.test");
    registry.add("app.accounts.admin.password", () -> "test-only-admin-password");
  }

  @org.junit.jupiter.api.BeforeEach
  void authenticateAsBootstrapAdmin() throws Exception {
    UUID adminId =
        jdbc.queryForObject(
            "SELECT id FROM accounts.users WHERE email = 'admin@health.test'", UUID.class);
    adminAccess =
        new Cookie(
            "HA_ACCESS",
            tokens.issue(adminId, Instant.now().plus(10, ChronoUnit.MINUTES)));
    MvcResult csrfResult = mvc.perform(get("/api/v1/csrf")).andReturn();
    csrf = csrfResult.getResponse().getCookie("XSRF-TOKEN").getValue();
  }

  private org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder signed(
      org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder request) {
    return request
        .cookie(adminAccess, new Cookie("XSRF-TOKEN", csrf))
        .header("X-XSRF-TOKEN", csrf);
  }

  private org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder signedAs(
      UUID userId,
      org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder request) {
    Cookie access =
        new Cookie(
            "HA_ACCESS",
            tokens.issue(userId, Instant.now().plus(10, ChronoUnit.MINUTES)));
    return request
        .cookie(access, new Cookie("XSRF-TOKEN", csrf))
        .header("X-XSRF-TOKEN", csrf);
  }

  @Test
  void initialRulesAwaitIndependentReviewAlongsideSyntheticFixtures() {
    assertThat(rules.listEvaluable()).isEmpty();
    assertThat(jdbc.queryForObject("SELECT count(*) FROM safety.rules WHERE is_synthetic", Integer.class))
        .isEqualTo(4);
    assertThat(jdbc.queryForObject("SELECT count(*) FROM safety.rules WHERE NOT is_synthetic", Integer.class))
        .isEqualTo(38);
    assertThat(jdbc.queryForObject("""
        SELECT count(DISTINCT name) FROM safety.rules
        WHERE NOT is_synthetic AND review_status = 'PENDING_REVIEW'
          AND NOT is_active AND source_verified_at IS NULL
        """, Integer.class)).isEqualTo(38);
    assertThat(jdbc.queryForObject(
        "SELECT count(DISTINCT care_level) FROM safety.rules WHERE NOT is_synthetic", Integer.class))
        .isEqualTo(5);
    assertThat(jdbc.queryForObject("""
        SELECT count(*) FROM safety.rules WHERE NOT is_synthetic AND care_level = 'EMERGENCY_NOW'
        AND cardinality(required_fields) = 0 AND specialty_ids = ARRAY['Cấp cứu']
        """, Integer.class)).isEqualTo(30);
    assertThat(jdbc.queryForObject(
        "SELECT count(*) FROM knowledge.review_events WHERE subject_type = 'RULE'", Integer.class)).isZero();
  }

  @Test
  @Transactional
  void initialImportRestoresOnlyMissingRules() throws Exception {
    jdbc.update("""
        DELETE FROM safety.rules WHERE NOT is_synthetic
        AND id <> (SELECT id FROM safety.rules WHERE NOT is_synthetic ORDER BY id LIMIT 1)
        """);
    var retained = jdbc.queryForObject("SELECT id FROM safety.rules WHERE NOT is_synthetic", UUID.class);
    initialRuleImport.run(null);
    assertThat(rules.get(retained)).isPresent();
    assertThat(jdbc.queryForObject(
        "SELECT count(*) FROM safety.rules WHERE NOT is_synthetic", Integer.class)).isEqualTo(38);
    assertThat(rules.listEvaluable()).isEmpty();
  }

  @Test
  @Transactional
  void upgradesLegacyPendingRulesInPlaceAndInvalidatesOnlyChangedVersions() throws Exception {
    // Simulate the demo before import tracking, with the original 12 missing specialties.
    jdbc.update("DELETE FROM safety.rule_imports");
    var ids = jdbc.queryForList("""
        SELECT id FROM safety.rules WHERE NOT is_synthetic AND care_level = 'EMERGENCY_NOW'
        ORDER BY id LIMIT 12
        """, UUID.class);
    for (UUID id : ids) {
      jdbc.update("UPDATE safety.rules SET specialty_ids = '{}', updated_at = '2026-01-01' WHERE id = ?", id);
    }
    String snapshot = "SELECT to_jsonb(r)::text FROM safety.rules r ORDER BY id";
    var reader = new RuleReviewRepository(JdbcClient.create(jdbc), rules, new ObjectMapper());
    String version = reader.find(ids.getFirst(), false).orElseThrow().version();
    initialRuleImport.run(null);
    assertThat(reader.find(ids.getFirst(), false).orElseThrow().version()).isNotEqualTo(version);
    for (UUID id : ids) {
      var rule = rules.get(id).orElseThrow();
      assertThat(rule.specialtyIds()).containsExactly("Cấp cứu");
      assertThat(rule.reviewStatus()).isEqualTo(ReviewStatus.PENDING_REVIEW);
    }
    var after = jdbc.queryForList(snapshot, String.class);
    assertThat(after).hasSize(42);
    assertThat(rules.listEvaluable()).isEmpty();
    initialRuleImport.run(null);
    assertThat(jdbc.queryForList(snapshot, String.class)).isEqualTo(after);
  }

  @Test
  @Transactional
  void restartPreservesExistingRulesAndReviewDecisions() throws Exception {
    jdbc.update("""
        UPDATE safety.rules SET review_status = 'RETURNED'
        WHERE id = (SELECT id FROM safety.rules WHERE NOT is_synthetic ORDER BY id LIMIT 1)
        """);
    String snapshot = "SELECT to_jsonb(r)::text FROM safety.rules r ORDER BY id";
    var before = jdbc.queryForList(snapshot, String.class);
    initialRuleImport.run(null);
    assertThat(jdbc.queryForList(snapshot, String.class)).isEqualTo(before);
  }

  @Test
  @Transactional
  void publicArticlesExposeSyntheticFlagsIndependentlyOfTheirTitles() throws Exception {
    // Both rows are test fixtures. The false flag exercises the real-data branch without real content.
    String title = "Bài kiểm tra cờ tổng hợp";
    String[] ids = {"00000000-0000-4000-8000-000000000090", "00000000-0000-4000-8000-000000000091"};
    for (int i = 0; i < ids.length; i++) {
      jdbc.update("""
          INSERT INTO knowledge.articles
            (id, title, topic, content, source_name, source_url, verified_at, review_status, is_synthetic)
          VALUES (?, ?, 'Kiểm thử', 'Nội dung giả lập.', 'Synthetic fixture',
                  'https://example.invalid/synthetic-flag', '2026-11-01T00:00:00Z', 'APPROVED', ?)
          """, UUID.fromString(ids[i]), title, i == 0);
    }
    mvc.perform(get("/api/v1/knowledge/articles").param("q", title))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.meta.status").value("DATABASE_RESULTS"))
        .andExpect(jsonPath("$.data.length()").value(2))
        .andExpect(jsonPath("$.data[0].title").value(title))
        .andExpect(jsonPath("$.data[1].title").value(title))
        .andExpect(jsonPath("$.data[0].isSynthetic").value(true))
        .andExpect(jsonPath("$.data[1].isSynthetic").value(false));
    for (int i = 0; i < ids.length; i++) {
      mvc.perform(get("/api/v1/knowledge/articles/" + ids[i]))
          .andExpect(status().isOk())
          .andExpect(jsonPath("$.meta.status").value("DATABASE_RESULTS"))
          .andExpect(jsonPath("$.data.title").value(title))
          .andExpect(jsonPath("$.data.isSynthetic").value(i == 0))
          .andExpect(jsonPath("$.data.source.verifiedAt").value("2026-11-01T00:00:00.000Z"));
    }
  }

  @Test
  void searchReadsSeededDatabaseAndHidesDrafts() throws Exception {
    mvc.perform(get("/api/v1/knowledge/articles"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.meta.status").value("DATABASE_RESULTS"))
        .andExpect(jsonPath("$.data.length()").value(1))
        .andExpect(jsonPath("$.data[0].id").value("00000000-0000-4000-8000-000000000010"))
        .andExpect(jsonPath("$.data[0].isSynthetic").value(true))
        .andExpect(jsonPath("$.data[0].source.verifiedAt").value("2026-10-29T00:00:00.000Z"));
    mvc.perform(get("/api/v1/knowledge/articles").param("q", "Bản nháp"))
        .andExpect(jsonPath("$.data.length()").value(0));
    mvc.perform(get("/api/v1/knowledge/facilities").param("q", "giả lập"))
        .andExpect(jsonPath("$.data[0].specialties[0]").value("Chuyên khoa thử nghiệm"));
    // LIKE wildcards in user input are matched literally.
    mvc.perform(get("/api/v1/knowledge/facilities").param("q", "%"))
        .andExpect(jsonPath("$.data.length()").value(0));
    // UC-11: filters and the detail are public, like the search
    mvc.perform(get("/api/v1/knowledge/facilities").param("province", "tỉnh kiểm thử"))
        .andExpect(jsonPath("$.data.length()").value(1));
    mvc.perform(get("/api/v1/knowledge/facilities/00000000-0000-4000-8000-000000000020"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.name").value("[TEST] Cơ sở giả lập A"))
        .andExpect(jsonPath("$.meta.status").value("DATABASE_RESULTS"));
    mvc.perform(get("/api/v1/knowledge/facilities/00000000-0000-4000-8000-000000000999"))
        .andExpect(status().isNotFound());
    // PostgreSQL rejects NUL in text; the query must be refused before it reaches the database.
    mvc.perform(get("/api/v1/knowledge/articles").param("q", "a\u0000b"))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.error.code").value("INVALID_QUERY"));
  }

  @Test
  @Transactional
  void publicArticleSearchPaginatesApprovedArticlesAndProtectsTheirDetails() throws Exception {
    String path = "/api/v1/knowledge/articles";
    String first = addArticle("51", "Giấc ngủ", "APPROVED", true);
    String second = addArticle("52", "Giấc ngủ", "APPROVED", true);
    addArticle("53", "Vận động", "APPROVED", true);
    List<String> hidden = List.of(
        addArticle("54", "Giấc ngủ", "DRAFT", true),
        addArticle("55", "Giấc ngủ", "PENDING_REVIEW", true),
        addArticle("56", "Giấc ngủ", "RETIRED", true),
        addArticle("57", "Giấc ngủ", "APPROVED", false),
        addArticle("58", "Giấc ngủ", "RETURNED", true));

    mvc.perform(get(path).param("q", "UC10").param("topic", "giấc ngủ").param("limit", "1"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data[0].id").value(first))
        .andExpect(jsonPath("$.data[0].content").doesNotExist())
        .andExpect(jsonPath("$.meta.total").value(2))
        .andExpect(jsonPath("$.meta.totalPages").value(2))
        .andExpect(jsonPath("$.meta.limit").value(1))
        .andExpect(jsonPath("$.meta.offset").value(0));
    mvc.perform(get(path).param("q", "uc10").param("topic", "Giấc ngủ")
            .param("limit", "1").param("offset", "1"))
        .andExpect(jsonPath("$.data[0].id").value(second));
    mvc.perform(get(path).param("q", "uc10").param("topic", "Giấc ngủ").param("offset", "2"))
        .andExpect(jsonPath("$.data").isEmpty())
        .andExpect(jsonPath("$.meta.total").value(2));
    mvc.perform(get(path).param("q", "%").param("topic", "giấc ngủ"))
        .andExpect(jsonPath("$.meta.total").value(0))
        .andExpect(jsonPath("$.meta.totalPages").value(0));

    mvc.perform(get(path + "/" + first))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.content").value("Nội dung kiểm thử UC-10"))
        .andExpect(jsonPath("$.data.source.verifiedAt").value("2026-10-30T00:00:00.000Z"))
        .andExpect(jsonPath("$.data.updatedAt").value("2026-11-01T00:00:00.000Z"));
    for (String id : hidden) {
      mvc.perform(get(path + "/" + id))
          .andExpect(status().isNotFound())
          .andExpect(jsonPath("$.error.code").value("NOT_FOUND"))
          .andExpect(jsonPath("$.data").doesNotExist());
    }
  }

  private String addArticle(String suffix, String topic, String status, boolean verified) {
    UUID id = UUID.fromString("00000000-0000-4000-8000-0000000000" + suffix);
    jdbc.update(
        """
        INSERT INTO knowledge.articles
          (id, title, topic, content, source_name, source_url, verified_at, updated_at, review_status)
        VALUES (?, '[TEST] UC10', ?, 'Nội dung kiểm thử UC-10', 'Synthetic fixture',
                'https://example.invalid/articles/uc10',
                CASE WHEN ? THEN TIMESTAMPTZ '2026-10-30 00:00:00Z' ELSE NULL END,
                TIMESTAMPTZ '2026-11-01 00:00:00Z', ?)
        """,
        id, topic, verified, status);
    return id.toString();
  }

  @Test
  void rbacAdminCanManageUsersRolesPermissionsAndAuditButRegularUsersCannot() throws Exception {
    Cookie userAccess =
        new Cookie(
            "HA_ACCESS",
            tokens.issue(
                UUID.fromString("00000000-0000-4000-8000-000000000001"),
                Instant.now().plus(10, ChronoUnit.MINUTES)));
    mvc.perform(get("/api/v1/accounts/roles").cookie(userAccess))
        .andExpect(status().isForbidden())
        .andExpect(jsonPath("$.error.code").value("ACCESS_DENIED"));

    mvc.perform(signed(get("/api/v1/accounts/users")))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.total").value(4));

    mvc.perform(
            get("/api/v1/accounts/users")
                .cookie(
                    new Cookie(
                        "HA_ACCESS",
                        tokens.issue(
                            UUID.fromString("00000000-0000-4000-8000-000000000001"),
                            Instant.now().plus(10, ChronoUnit.MINUTES)))))
        .andExpect(status().isForbidden())
        .andExpect(jsonPath("$.error.code").value("ACCESS_DENIED"));

    mvc.perform(
            signed(post("/api/v1/accounts/users"))
                .contentType(MediaType.APPLICATION_JSON)
                .content(
                    """
                    {"email":"created-by-admin@example.test","displayName":"Tài khoản mới",
                     "password":"initial-password-123"}
                    """))
        .andExpect(status().isCreated())
        .andExpect(jsonPath("$.data.email").value("created-by-admin@example.test"))
        .andExpect(jsonPath("$.data.roles[0]").value("USER"));
    UUID createdUserId =
        jdbc.queryForObject(
            "SELECT id FROM accounts.users WHERE email = 'created-by-admin@example.test'",
            UUID.class);
    assertThat(
            jdbc.queryForObject(
                "SELECT count(*) FROM accounts.consents WHERE user_id = ?",
                Integer.class,
                createdUserId))
        .isZero();
    mvc.perform(
            signedAs(
                    createdUserId,
                    post("/api/v1/accounts/me/consent"))
                .contentType(MediaType.APPLICATION_JSON)
                .content(
                    """
                    {"termsAccepted":true,"healthDataProcessingAccepted":true,
                     "nonDiagnosticAcknowledged":true,"adultConfirmed":true,"termsVersion":"v1"}
                    """))
        .andExpect(status().isOk());
    assertThat(
            jdbc.queryForObject(
                """
                SELECT health_data_processing_accepted FROM accounts.consents
                WHERE user_id = ? AND terms_version = 'v1'
                """,
                Boolean.class,
                createdUserId))
        .isTrue();

    mvc.perform(signed(get("/api/v1/accounts/roles")))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.length()").value(4))
        .andExpect(jsonPath("$.data[1].key").value("CONTENT_EXPERT"))
        .andExpect(jsonPath("$.data[1].permissions[0]").exists());

    mvc.perform(
            signed(post("/api/v1/accounts/permissions"))
                .contentType(MediaType.APPLICATION_JSON)
                .content(
                    """
                    {"key":"AUDIT_EXPORT","name":"Xuất nhật ký","description":"Xuất báo cáo audit"}
                    """))
        .andExpect(status().isCreated())
        .andExpect(jsonPath("$.data.key").value("AUDIT_EXPORT"));

    mvc.perform(
            signed(post("/api/v1/accounts/roles"))
                .contentType(MediaType.APPLICATION_JSON)
                .content(
                    """
                    {"key":"AUDIT_VIEWER","name":"Người xem audit","description":"Vai trò kiểm thử",
                     "permissions":["AUDIT_EXPORT"]}
                    """))
        .andExpect(status().isCreated())
        .andExpect(jsonPath("$.data.permissions[0]").value("AUDIT_EXPORT"));

    mvc.perform(
            signed(put("/api/v1/accounts/roles/AUDIT_VIEWER/permissions"))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"permissions\":[\"AUDIT_EXPORT\",\"RBAC_MANAGE\"]}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.permissions.length()").value(2));

    mvc.perform(
            signed(put(
                    "/api/v1/accounts/users/00000000-0000-4000-8000-000000000001/roles"))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"roles\":[\"USER\",\"AUDIT_VIEWER\"]}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.roles[0]").value("AUDIT_VIEWER"));

    mvc.perform(
            get("/api/v1/accounts/roles")
                .cookie(userAccess, new Cookie("XSRF-TOKEN", csrf)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.length()").value(5));

    mvc.perform(
            signed(get("/api/v1/accounts/users"))
                .param("q", "user@example.invalid")
                .param("role", "AUDIT_VIEWER"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.total").value(1))
        .andExpect(jsonPath("$.data.items[0].email").value("user@example.invalid"));

    mvc.perform(
            signed(
                org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete(
                    "/api/v1/accounts/permissions/AUDIT_EXPORT")))
        .andExpect(status().isConflict())
        .andExpect(jsonPath("$.error.code").value("PERMISSION_IN_USE"));

    mvc.perform(
            signed(
                    patch(
                        "/api/v1/accounts/users/00000000-0000-4000-8000-000000000001/status"))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"status\":\"LOCKED\"}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.status").value("LOCKED"));

    mvc.perform(
            signed(
                    patch(
                        "/api/v1/accounts/users/00000000-0000-4000-8000-000000000001/status"))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"status\":\"ACTIVE\"}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.status").value("ACTIVE"));

    mvc.perform(signed(get("/api/v1/accounts/audit-logs")).param("targetType", "USER"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.total").value(5));
  }

  @Test
  @Transactional
  void privateRoutesCheckSessionAndMappedPermissions() throws Exception {
    UUID userId = UUID.fromString("00000000-0000-4000-8000-000000000001");
    mvc.perform(
            get("/api/v1/knowledge/reviews")
                .header("X-User-ID", userId.toString())
                .header("X-Role", "CONTENT_EXPERT"))
        .andExpect(status().isUnauthorized())
        .andExpect(jsonPath("$.error.code").value("SESSION_INVALID"));
    mvc.perform(
            post("/api/v1/accounts/confirm-deletion")
                .cookie(new Cookie("XSRF-TOKEN", csrf))
                .header("X-XSRF-TOKEN", csrf))
        .andExpect(status().isUnauthorized())
        .andExpect(jsonPath("$.error.code").value("SESSION_INVALID"));

    for (Object[] route :
        List.of(
            new Object[] {HttpMethod.GET, "/api/v1/safety/rules"},
            new Object[] {HttpMethod.POST, "/api/v1/safety/rules"},
            new Object[] {HttpMethod.GET, "/api/v1/safety/rules/00000000-0000-0000-0000-000000000000"},
            new Object[] {HttpMethod.PATCH, "/api/v1/safety/rules/00000000-0000-0000-0000-000000000000"},
            new Object[] {HttpMethod.POST, "/api/v1/safety/rules/00000000-0000-0000-0000-000000000000/submit"},
            new Object[] {HttpMethod.POST, "/api/v1/knowledge/articles"},
            new Object[] {HttpMethod.PATCH, "/api/v1/knowledge/articles/00000000-0000-0000-0000-000000000000"},
            new Object[] {HttpMethod.DELETE, "/api/v1/knowledge/articles/00000000-0000-0000-0000-000000000000"},
            new Object[] {HttpMethod.POST, "/api/v1/knowledge/articles/00000000-0000-0000-0000-000000000000/submit"},
            new Object[] {HttpMethod.GET, "/api/v1/knowledge/authoring/articles"},
            new Object[] {HttpMethod.GET, "/api/v1/knowledge/authoring/templates/00000000-0000-0000-0000-000000000000"},
            new Object[] {HttpMethod.POST, "/api/v1/knowledge/templates"},
            new Object[] {HttpMethod.PATCH, "/api/v1/knowledge/templates/00000000-0000-0000-0000-000000000000"},
            new Object[] {HttpMethod.DELETE, "/api/v1/knowledge/templates/00000000-0000-0000-0000-000000000000"},
            new Object[] {HttpMethod.POST, "/api/v1/knowledge/templates/00000000-0000-0000-0000-000000000000/submit"},
            new Object[] {HttpMethod.GET, "/api/v1/knowledge/reviews"},
            new Object[] {HttpMethod.POST, "/api/v1/knowledge/reviews/00000000-0000-0000-0000-000000000000/decision"},
            new Object[] {HttpMethod.GET, "/api/v1/knowledge/feedback"},
            new Object[] {HttpMethod.PATCH, "/api/v1/knowledge/feedback/00000000-0000-0000-0000-000000000000"})) {
      mvc.perform(
              signedAs(
                  userId,
                  org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request(
                      (HttpMethod) route[0], (String) route[1])))
          .andExpect(status().isForbidden())
          .andExpect(jsonPath("$.error.code").value("ACCESS_DENIED"));
    }

    jdbc.update(
        "INSERT INTO accounts.user_roles (user_id, role) VALUES (?, 'CONTENT_EXPERT')",
        userId);
    mvc.perform(signedAs(userId, get("/api/v1/safety/rules")))
        .andExpect(status().isOk());
    // UC-15: the content expert reaches the authoring service, which refuses an empty draft
    mvc.perform(
            signedAs(userId, post("/api/v1/knowledge/articles"))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{}"))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.error.code").value("INVALID_INPUT"));
    mvc.perform(signedAs(userId, get("/api/v1/knowledge/authoring/templates")))
        .andExpect(status().isOk());

    mvc.perform(
            signed(post("/api/v1/accounts/confirm-deletion"))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{}"))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.error.code").value("OTP_INVALID"));
    // UC-19: the admin passes the permission check; no stats service is configured in this test
    mvc.perform(signed(get("/api/v1/health/statistics")))
        .andExpect(status().isServiceUnavailable())
        .andExpect(jsonPath("$.error.code").value("HEALTH_STATS_UNAVAILABLE"));
    mvc.perform(
            signedAs(userId, get("/api/v1/health/statistics")))
        .andExpect(status().isForbidden())
        .andExpect(jsonPath("$.error.code").value("ACCESS_DENIED"));

    jdbc.update(
        "UPDATE accounts.consents SET health_data_processing_accepted = false WHERE user_id = ?",
        userId);
    // The staff restriction takes precedence over the personal consent check.
    mvc.perform(signedAs(userId, post("/api/v1/chat/messages"))
            .contentType(MediaType.APPLICATION_JSON)
            .content("{\"message\":\"[TEST] Hello\"}"))
        .andExpect(status().isForbidden())
        .andExpect(jsonPath("$.error.code").value("ACCESS_DENIED"));
    jdbc.update("DELETE FROM accounts.user_roles WHERE user_id = ? AND role = 'CONTENT_EXPERT'", userId);
    mvc.perform(
            signedAs(userId, post("/api/v1/chat/messages"))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"message\":\"I have a fever\"}"))
        .andExpect(status().isForbidden())
        .andExpect(jsonPath("$.error.code").value("HEALTH_CONSENT_REQUIRED"));
  }
}
