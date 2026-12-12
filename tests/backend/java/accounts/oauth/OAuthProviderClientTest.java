package accounts.oauth;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import accounts.config.AccountsProperties;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.JsonNodeFactory;
import java.net.URI;
import java.time.Instant;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.Function;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.HttpServerErrorException;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import shared.web.ApiException;

class OAuthProviderClientTest {
  @Test
  void retriesTransientProviderFailureOnce() {
    AtomicInteger attempts = new AtomicInteger();
    JsonNode claims = validGoogleClaims();
    TestOAuthProviderClient client =
        new TestOAuthProviderClient(
            uri -> {
              if (attempts.incrementAndGet() == 1)
                throw new ResourceAccessException("connection reset");
              return claims;
            });

    VerifiedOAuthIdentity identity = client.verify(OAuthProvider.GOOGLE, "test-token");

    assertEquals(2, attempts.get());
    assertEquals("google-subject", identity.subject());
  }

  @Test
  void retriesProviderServerErrorOnce() {
    AtomicInteger attempts = new AtomicInteger();
    JsonNode claims = validGoogleClaims();
    TestOAuthProviderClient client =
        new TestOAuthProviderClient(
            uri -> {
              if (attempts.incrementAndGet() == 1)
                throw new HttpServerErrorException(HttpStatus.SERVICE_UNAVAILABLE);
              return claims;
            });

    VerifiedOAuthIdentity identity = client.verify(OAuthProvider.GOOGLE, "test-token");

    assertEquals(2, attempts.get());
    assertEquals("google-subject", identity.subject());
  }

  @Test
  void doesNotRetryInvalidProviderToken() {
    AtomicInteger attempts = new AtomicInteger();
    TestOAuthProviderClient client =
        new TestOAuthProviderClient(
            uri -> {
              attempts.incrementAndGet();
              throw new HttpClientErrorException(HttpStatus.BAD_REQUEST);
            });

    assertThrows(
        ApiException.class, () -> client.verify(OAuthProvider.GOOGLE, "invalid-token"));
    assertEquals(1, attempts.get());
  }

  private static JsonNode validGoogleClaims() {
    var claims = JsonNodeFactory.instance.objectNode();
    claims.put("aud", "google-client");
    claims.put("iss", "https://accounts.google.com");
    claims.put("exp", Instant.now().plusSeconds(600).getEpochSecond());
    claims.put("email_verified", true);
    claims.put("sub", "google-subject");
    claims.put("email", "user@example.com");
    claims.put("name", "Test User");
    return claims;
  }

  private static final class TestOAuthProviderClient extends OAuthProviderClient {
    private final Function<URI, JsonNode> request;

    private TestOAuthProviderClient(Function<URI, JsonNode> request) {
      super(
          RestClient.builder(),
          new AccountsProperties("v1", "google-client", null, null));
      this.request = request;
    }

    @Override
    JsonNode executeProviderRequest(URI uri) {
      return request.apply(uri);
    }
  }
}
