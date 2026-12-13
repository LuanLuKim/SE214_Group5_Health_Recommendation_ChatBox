package system;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springdoc.core.properties.SwaggerUiConfigProperties;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest(
    classes = HealthAssistantApplication.class,
    properties = {
      "SWAGGER_ENABLED=true",
      "app.web-origin=http://127.0.0.1:5173,http://localhost:5173"
    })
@AutoConfigureMockMvc
class SwaggerEnabledTest {
  @Autowired MockMvc mvc;
  @Autowired SwaggerUiConfigProperties swaggerUiConfig;

  @Test
  void swaggerUiUsesBackendCsrfCookieAndHeader() {
    assertThat(swaggerUiConfig.getCsrf().isEnabled()).isTrue();
    assertThat(swaggerUiConfig.getCsrf().getCookieName()).isEqualTo("XSRF-TOKEN");
    assertThat(swaggerUiConfig.getCsrf().getHeaderName()).isEqualTo("X-XSRF-TOKEN");
  }

  @Test
  void documentedFrontendOriginIsAllowedForApiRequests() throws Exception {
    mvc.perform(
            get("/api/v1/modules")
                .header("Origin", "http://127.0.0.1:5173"))
        .andExpect(status().isOk())
        .andExpect(header().string("Access-Control-Allow-Origin", "http://127.0.0.1:5173"))
        .andExpect(header().string("Access-Control-Allow-Credentials", "true"));
  }

  @Test
  void localhostFrontendOriginPassesApiPreflight() throws Exception {
    mvc.perform(
            org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options(
                    "/api/v1/accounts/oauth")
                .header("Origin", "http://localhost:5173")
                .header("Access-Control-Request-Method", "POST")
                .header("Access-Control-Request-Headers", "content-type,x-xsrf-token"))
        .andExpect(status().isOk())
        .andExpect(header().string("Access-Control-Allow-Origin", "http://localhost:5173"));
  }

  @Test
  void swaggerUiAndOpenApiAreAvailableWhenExplicitlyEnabled() throws Exception {
    mvc.perform(get("/swagger-ui.html")).andExpect(status().is3xxRedirection());
    mvc.perform(get("/swagger-ui/index.html"))
        .andExpect(status().isOk())
        .andExpect(
            header()
                .string(
                    "Content-Security-Policy",
                    org.hamcrest.Matchers.containsString("style-src 'self'")));
    mvc.perform(get("/swagger-ui/swagger-ui-bundle.js"))
        .andExpect(status().isOk())
        .andExpect(
            header()
                .string(
                    "Content-Security-Policy",
                    org.hamcrest.Matchers.containsString("script-src 'self'")));
    mvc.perform(get("/v3/api-docs"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.info.title").value("Health Recommendation API"))
        .andExpect(jsonPath("$.paths['/api/v1/knowledge/articles']").exists());
  }
}
