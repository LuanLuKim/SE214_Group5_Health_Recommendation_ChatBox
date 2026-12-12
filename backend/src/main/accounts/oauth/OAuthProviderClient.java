package accounts.oauth;

import java.net.URI;
import java.net.http.HttpClient;
import java.time.Duration;
import java.time.Instant;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import accounts.config.AccountsProperties;
import com.fasterxml.jackson.databind.JsonNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Profile;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;
import org.springframework.web.util.UriComponentsBuilder;
import shared.web.ApiException;
import shared.web.RequestIds;

@Component
@Profile("postgres")
public class OAuthProviderClient implements OAuthProviderVerifier {
  private static final Logger log = LoggerFactory.getLogger(OAuthProviderClient.class);
  private static final String GOOGLE_TOKEN_INFO = "https://oauth2.googleapis.com/tokeninfo";
  private static final String FACEBOOK_GRAPH = "https://graph.facebook.com";
  private static final int MAX_PROVIDER_ATTEMPTS = 2;
  private static final Duration RETRY_DELAY = Duration.ofMillis(300);
  private static final Duration MAX_RETRY_AFTER = Duration.ofSeconds(2);

  private final RestClient http;
  private final AccountsProperties properties;

  public OAuthProviderClient(RestClient.Builder builder, AccountsProperties properties) {
    var client =
        HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(3))
            .followRedirects(HttpClient.Redirect.NEVER)
            .build();
    var requestFactory = new JdkClientHttpRequestFactory(client);
    requestFactory.setReadTimeout(Duration.ofSeconds(5));
    this.http = builder.requestFactory(requestFactory).build();
    this.properties = properties;
  }

  @Override
  public VerifiedOAuthIdentity verify(OAuthProvider provider, String token) {
    return switch (provider) {
      case GOOGLE -> verifyGoogle(token);
      case FACEBOOK -> verifyFacebook(token);
    };
  }

  private VerifiedOAuthIdentity verifyGoogle(String token) {
    if (isBlank(properties.googleClientId())) {
      log.warn("OAuth provider not configured requestId={} provider=GOOGLE", requestId());
      throw ApiException.oauthProviderUnavailable();
    }
    URI uri =
        UriComponentsBuilder.fromUriString(GOOGLE_TOKEN_INFO)
            .queryParam("id_token", token)
            .build()
            .encode()
            .toUri();
    JsonNode claims = get(uri);
    long expiresAt = longClaim(claims, "exp");
    String issuer = textClaim(claims, "iss");
    boolean verifiedEmail =
        "true".equalsIgnoreCase(textClaim(claims, "email_verified"));
    if (!properties.googleClientId().equals(textClaim(claims, "aud"))
        || !(issuer.equals("accounts.google.com") || issuer.equals("https://accounts.google.com"))
        || expiresAt <= Instant.now().getEpochSecond()
        || !verifiedEmail) {
      throw ApiException.oauthVerificationFailed();
    }
    return new VerifiedOAuthIdentity(
        OAuthProvider.GOOGLE,
        textClaim(claims, "sub"),
        textClaim(claims, "email"),
        textClaim(claims, "name"));
  }

  private VerifiedOAuthIdentity verifyFacebook(String token) {
    if (isBlank(properties.facebookAppId()) || isBlank(properties.facebookAppSecret())) {
      log.warn("OAuth provider not configured requestId={} provider=FACEBOOK", requestId());
      throw ApiException.oauthProviderUnavailable();
    }
    String appAccessToken = properties.facebookAppId() + "|" + properties.facebookAppSecret();
    URI debugUri =
        UriComponentsBuilder.fromUriString(FACEBOOK_GRAPH + "/debug_token")
            .queryParam("input_token", token)
            .queryParam("access_token", appAccessToken)
            .build()
            .encode()
            .toUri();
    JsonNode debug = get(debugUri);
    JsonNode data = debug.path("data");
    String userId = textClaim(data, "user_id");
    if (!data.path("is_valid").asBoolean(false)
        || !properties.facebookAppId().equals(textClaim(data, "app_id"))
        || userId.isBlank()
        || (longClaim(data, "expires_at") != 0
            && longClaim(data, "expires_at") <= Instant.now().getEpochSecond())) {
      throw ApiException.oauthVerificationFailed();
    }

    URI profileUri =
        UriComponentsBuilder.fromUriString(FACEBOOK_GRAPH + "/me")
            .queryParam("fields", "id,name,email")
            .queryParam("access_token", token)
            .build()
            .encode()
            .toUri();
    JsonNode profile = get(profileUri);
    String subject = textClaim(profile, "id");
    if (!userId.equals(subject)) throw ApiException.oauthVerificationFailed();
    return new VerifiedOAuthIdentity(
        OAuthProvider.FACEBOOK,
        subject,
        textClaim(profile, "email"),
        textClaim(profile, "name"));
  }

  private JsonNode get(URI uri) {
    for (int attempt = 1; attempt <= MAX_PROVIDER_ATTEMPTS; attempt++) {
      try {
        JsonNode response = executeProviderRequest(uri);
        if (response == null) throw ApiException.oauthVerificationFailed();
        return response;
      } catch (RestClientResponseException e) {
        int status = e.getStatusCode().value();
        if (e.getStatusCode().is4xxClientError() && status != 408 && status != 429)
          throw ApiException.oauthVerificationFailed();
        if (isRetryableStatus(status) && attempt < MAX_PROVIDER_ATTEMPTS) {
          Duration delay = retryDelay(e);
          if (delay != null && waitBeforeRetry(delay)) {
            log.info(
                "Retrying OAuth provider request attempt={} requestId={} endpoint={} status={}",
                attempt + 1,
                requestId(),
                endpoint(uri),
                status);
            continue;
          }
        }
        log.warn(
            "OAuth provider returned HTTP status={} requestId={} endpoint={}",
            status,
            requestId(),
            endpoint(uri));
        throw ApiException.oauthProviderUnavailable();
      } catch (ResourceAccessException e) {
        if (attempt < MAX_PROVIDER_ATTEMPTS && waitBeforeRetry(RETRY_DELAY)) {
          log.info(
              "Retrying OAuth provider request attempt={} requestId={} endpoint={} reason=network",
              attempt + 1,
              requestId(),
              endpoint(uri));
          continue;
        }
        log.warn(
            "OAuth provider request failed requestId={} endpoint={} causes={}",
            requestId(),
            endpoint(uri),
            exceptionTypes(e));
        throw ApiException.oauthProviderUnavailable();
      } catch (RestClientException e) {
        log.warn(
            "OAuth provider request failed requestId={} endpoint={} causes={}",
            requestId(),
            endpoint(uri),
            exceptionTypes(e));
        throw ApiException.oauthProviderUnavailable();
      }
    }
    throw ApiException.oauthProviderUnavailable();
  }

  JsonNode executeProviderRequest(URI uri) {
    return http.get().uri(uri).retrieve().body(JsonNode.class);
  }

  private static boolean isRetryableStatus(int status) {
    return status == 408 || status == 429 || (status >= 500 && status < 600);
  }

  private static Duration retryDelay(RestClientResponseException exception) {
    var headers = exception.getResponseHeaders();
    String retryAfter = headers == null ? null : headers.getFirst("Retry-After");
    if (retryAfter == null || retryAfter.isBlank()) return RETRY_DELAY;

    Duration delay;
    try {
      long seconds = Long.parseLong(retryAfter.trim());
      delay = seconds < 0 ? RETRY_DELAY : Duration.ofSeconds(seconds);
    } catch (NumberFormatException e) {
      try {
        delay =
            Duration.between(
                Instant.now(),
                ZonedDateTime.parse(retryAfter, DateTimeFormatter.RFC_1123_DATE_TIME).toInstant());
      } catch (DateTimeParseException invalidDate) {
        return RETRY_DELAY;
      }
    }

    if (delay.isNegative()) return Duration.ZERO;
    return delay.compareTo(MAX_RETRY_AFTER) <= 0 ? delay : null;
  }

  private static boolean waitBeforeRetry(Duration delay) {
    if (Thread.currentThread().isInterrupted()) return false;
    try {
      long millis = delay.toMillis();
      int nanos = (int) delay.minusMillis(millis).toNanos();
      Thread.sleep(millis, nanos);
      return true;
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
      return false;
    }
  }

  private static String requestId() {
    if (RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes attributes) {
      String requestId = RequestIds.get(attributes.getRequest());
      return requestId.isBlank() ? "none" : requestId;
    }
    return "none";
  }

  private static String endpoint(URI uri) {
    return uri.getHost() + uri.getPath();
  }

  private static String exceptionTypes(Throwable exception) {
    var types = new StringBuilder();
    for (Throwable cause = exception; cause != null; cause = cause.getCause()) {
      if (!types.isEmpty()) types.append(" <- ");
      types.append(cause.getClass().getName());
    }
    return types.toString();
  }

  private static String textClaim(JsonNode node, String name) {
    JsonNode claim = node.path(name);
    return claim.isMissingNode() || claim.isNull() ? "" : claim.asText("");
  }

  private static long longClaim(JsonNode node, String name) {
    try {
      return Long.parseLong(textClaim(node, name));
    } catch (NumberFormatException e) {
      return 0;
    }
  }

  private static boolean isBlank(String value) {
    return value == null || value.isBlank();
  }
}
