package accounts;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import accounts.rbac.DemoAccountBootstrap;
import jakarta.servlet.http.Cookie;
import java.sql.Connection;
import java.sql.Statement;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
import support.TestDatabase;
import system.HealthAssistantApplication;

/** SCRUM-50: demo accounts for every role log in, run again unchanged and never take over another account. */
@SpringBootTest(classes = HealthAssistantApplication.class)
@AutoConfigureMockMvc
@ActiveProfiles("postgres")
class DemoAccountBootstrapTest {
  private static final String DATABASE = "demo_accounts_test";
  private static final String USER_EMAIL = "nguoidung@demo.test";
  private static final String USER_PASSWORD = "test-only-demo-user-password";
  private static final String EXPERT_EMAIL = "chuyengia@demo.test";
  private static final String EXPERT_PASSWORD = "test-only-demo-expert-password";

  @Autowired MockMvc mvc;
  @Autowired JdbcClient jdbc;
  @Autowired DemoAccountBootstrap bootstrap;

  @DynamicPropertySource
  static void database(DynamicPropertyRegistry registry) throws Exception {
    try (Connection connection = TestDatabase.server().getPostgresDatabase().getConnection();
        Statement statement = connection.createStatement()) {
      statement.execute("CREATE DATABASE " + DATABASE);
    }
    registry.add("spring.datasource.url", () -> TestDatabase.jdbcUrl(DATABASE));
    registry.add("spring.datasource.username", () -> "postgres");
    registry.add("spring.datasource.password", () -> "postgres");
    registry.add("app.data-mode", () -> "postgres");
    registry.add("app.seed-synthetic", () -> "true");
    registry.add("app.accounts.terms-version", () -> "v1");
    registry.add("app.accounts.auth-token.secret", () -> "test-only-auth-token-secret-at-least-32-bytes");
    registry.add("app.rate-limit-per-minute", () -> "10000");
    registry.add("app.accounts.demo.enabled", () -> "true");
    registry.add("app.accounts.demo.user-email", () -> USER_EMAIL);
    registry.add("app.accounts.demo.user-password", () -> USER_PASSWORD);
    registry.add("app.accounts.demo.expert-email", () -> EXPERT_EMAIL);
    registry.add("app.accounts.demo.expert-password", () -> EXPERT_PASSWORD);
  }

  @Test
  void demoAccountsGetTheirRolesAndConsentAndCanLogIn() throws Exception {
    assertThat(roles(USER_EMAIL)).containsExactly("USER");
    assertThat(roles(EXPERT_EMAIL)).containsExactly("CONTENT_EXPERT", "USER");
    assertThat(
            jdbc.sql(
                    """
                    SELECT bool_and(c.health_data_processing_accepted AND c.non_diagnostic_acknowledged)
                    FROM accounts.consents c JOIN accounts.users u ON u.id = c.user_id
                    WHERE u.email IN (:user, :expert) AND c.terms_version = 'v1'
                    """)
                .param("user", USER_EMAIL)
                .param("expert", EXPERT_EMAIL)
                .query(Boolean.class)
                .single())
        .isTrue();
    login(USER_EMAIL, USER_PASSWORD).andExpect(status().isOk());
    login(EXPERT_EMAIL, EXPERT_PASSWORD).andExpect(status().isOk());
  }

  @Test
  void runningAgainKeepsTheSameAccounts() {
    UUID before = id(USER_EMAIL);
    bootstrap.run(null);
    assertThat(id(USER_EMAIL)).isEqualTo(before);
    assertThat(
            jdbc.sql("SELECT count(*) FROM accounts.users WHERE email IN (:user, :expert)")
                .param("user", USER_EMAIL)
                .param("expert", EXPERT_EMAIL)
                .query(Integer.class)
                .single())
        .isEqualTo(2);
  }

  @Test
  void refusesAnExistingAccountWithoutTheDemoRoles() {
    UUID expert = id(EXPERT_EMAIL);
    jdbc.sql("DELETE FROM accounts.user_roles WHERE user_id = :id AND role = 'CONTENT_EXPERT'")
        .param("id", expert)
        .update();
    try {
      assertThatThrownBy(() -> bootstrap.run(null))
          .isInstanceOf(IllegalStateException.class)
          .hasMessageContaining("DEMO_EXPERT_EMAIL");
      assertThat(roles(EXPERT_EMAIL)).containsExactly("USER");
    } finally {
      jdbc.sql("INSERT INTO accounts.user_roles (user_id, role) VALUES (:id, 'CONTENT_EXPERT')")
          .param("id", expert)
          .update();
    }
  }

  private UUID id(String email) {
    return jdbc.sql("SELECT id FROM accounts.users WHERE email = :email")
        .param("email", email)
        .query(UUID.class)
        .single();
  }

  private List<String> roles(String email) {
    return jdbc.sql(
            """
            SELECT r.role FROM accounts.user_roles r JOIN accounts.users u ON u.id = r.user_id
            WHERE u.email = :email ORDER BY r.role
            """)
        .param("email", email)
        .query(String.class)
        .list();
  }

  private ResultActions login(String email, String password) throws Exception {
    Cookie csrf =
        mvc.perform(MockMvcRequestBuilders.get("/api/v1/csrf"))
            .andReturn()
            .getResponse()
            .getCookie("XSRF-TOKEN");
    return mvc.perform(
        MockMvcRequestBuilders.post("/api/v1/accounts/login")
            .cookie(csrf)
            .header("X-XSRF-TOKEN", csrf.getValue())
            .contentType(MediaType.APPLICATION_JSON)
            .content("{\"email\":\"%s\",\"password\":\"%s\"}".formatted(email, password)));
  }
}
