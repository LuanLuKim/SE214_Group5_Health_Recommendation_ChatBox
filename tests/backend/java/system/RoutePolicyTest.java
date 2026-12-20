package system;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;

import accounts.auth.AccessTokenService;
import jakarta.servlet.Filter;
import jakarta.servlet.ServletContext;
import jakarta.servlet.http.Cookie;
import java.sql.Connection;
import java.sql.Statement;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpMethod;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;
import support.TestDatabase;

/** Exercise the real filter chain and database permissions without dispatching any business writes. */
@SpringBootTest(classes = HealthAssistantApplication.class)
@ActiveProfiles("postgres")
@Transactional
class RoutePolicyTest {
  @Autowired @Qualifier("springSecurityFilterChain") Filter security;
  @Autowired @Qualifier("requestMappingHandlerMapping") RequestMappingHandlerMapping routes;
  @Autowired ServletContext context;
  @Autowired AccessTokenService tokens;
  @Autowired JdbcTemplate jdbc;

  @DynamicPropertySource
  static void database(DynamicPropertyRegistry registry) throws Exception {
    try (Connection c = TestDatabase.server().getPostgresDatabase().getConnection();
        Statement s = c.createStatement()) {
      s.execute("CREATE DATABASE route_policy");
    }
    registry.add("spring.datasource.url", () -> TestDatabase.jdbcUrl("route_policy"));
    registry.add("spring.datasource.username", () -> "postgres");
    registry.add("spring.datasource.password", () -> "postgres");
    registry.add("app.data-mode", () -> "postgres");
    registry.add("app.seed-synthetic", () -> "true");
    registry.add("app.accounts.auth-token.secret", () -> "test-only-route-policy-secret-at-least-32-bytes");
  }

  private enum Scope {
    PUBLIC, ACCOUNT, PERSONAL, REVIEW, ADMIN
  }

  private static Scope scope(String method, String path) {
    if (method.equals("GET") && (path.matches("/(modules|accounts|chat|health|knowledge|lifestyle|safety|csrf)")
        || path.matches("/knowledge/(articles|facilities)(/\\{id})?")
        || path.matches("/accounts/(terms/current|oauth/config)"))) return Scope.PUBLIC;
    if (method.equals("POST") && path.matches(
        "/accounts/(register(/verify|/resend)?|login|logout|refresh|oauth|forgot-password|reset-password)"))
      return Scope.PUBLIC;
    if (path.matches("/accounts/(me(/.*)?|confirm-deletion)")) return Scope.ACCOUNT;
    if (path.matches("/accounts/(users|roles|permissions|audit-logs)(/.*)?")
        || path.equals("/health/statistics")) return Scope.ADMIN;
    if (path.matches("/(chat|lifestyle)/.*|/health/(profile|metrics)(/.*)?")) return Scope.PERSONAL;
    if (path.matches("/(knowledge|safety)/.*")) return Scope.REVIEW;
    throw new AssertionError("Classify new API route " + method + " " + path);
  }

  @Test
  void everyMappedApiChecksGuestAndAllRoleCombinations() throws Exception {
    var user = UUID.fromString("00000000-0000-4000-8000-000000000001");
    var csrf = UUID.randomUUID().toString();
    var roles = List.of("USER", "CONTENT_EXPERT", "ADMIN");
    for (int mask = 0; mask < 8; mask++) {
      jdbc.update("DELETE FROM accounts.user_roles WHERE user_id = ?", user);
      for (int i = 0; i < roles.size(); i++) {
        if ((mask & (1 << i)) != 0)
          jdbc.update("INSERT INTO accounts.user_roles (user_id, role) VALUES (?, ?)", user, roles.get(i));
      }
      Set<Scope> checked = java.util.EnumSet.noneOf(Scope.class);
      var access = new Cookie("HA_ACCESS", tokens.issue(user, Instant.now().plusSeconds(300)));
      int count = 0;
      for (var mapping : routes.getHandlerMethods().keySet()) {
        for (var path : mapping.getPatternValues()) {
          if (!path.startsWith("/api/v1/")) continue;
          assertThat(mapping.getMethodsCondition().getMethods()).isNotEmpty();
          for (var verb : mapping.getMethodsCondition().getMethods()) {
            var scope = scope(verb.name(), path.substring("/api/v1".length()));
            checked.add(scope);
            boolean allow = switch (scope) {
              case PUBLIC -> true;
              case ACCOUNT -> mask != 0;
              case PERSONAL -> mask == 1;
              case REVIEW -> (mask & 2) != 0;
              case ADMIN -> (mask & 4) != 0;
            };
            var uri = path.replaceAll("\\{[^}]+}", "sample");
            var builder = request(HttpMethod.valueOf(verb.name()), uri)
                .servletPath(uri).cookie(new Cookie("XSRF-TOKEN", csrf)).header("X-XSRF-TOKEN", csrf);
            if (mask != 0) builder.cookie(access);
            var response = new MockHttpServletResponse();
            security.doFilter(builder.buildRequest(context), response,
                (req, res) -> ((jakarta.servlet.http.HttpServletResponse) res).setStatus(204));
            assertThat(response.getStatus()).as("%s %s role mask %d", verb, path, mask)
                .isEqualTo(allow ? 204 : mask == 0 ? 401 : 403);
            count++;
          }
        }
      }
      assertThat(checked).containsExactlyInAnyOrder(Scope.values());
      System.out.printf("Route policy: mask %d, %d method/path checks passed%n", mask, count);
    }
  }
}
