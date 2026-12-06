package knowledge.review;

import static knowledge.review.ReviewQuery.*;

import chat.api.AnonymousFeedbackQuery.AnonymousFeedback;
import chat.api.AnonymousFeedbackQuery.FeedbackFilter;
import chat.api.AnonymousFeedbackQuery.Status;
import com.fasterxml.jackson.databind.JsonNode;
import jakarta.servlet.http.HttpServletRequest;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import knowledge.review.ReviewContracts.FeedbackResolutionResult;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import shared.web.ApiException;
import shared.web.ApiResponse;
import shared.web.CurrentUser;

/** UC-17 feedback routes; existing security guards require CONTENT_REVIEW and CSRF for PATCH. */
@RestController
@RequestMapping("/api/v1/knowledge/feedback")
public class FeedbackController {
  private final Optional<FeedbackService> feedback;
  public FeedbackController(Optional<FeedbackService> feedback) { this.feedback = feedback; }

  @GetMapping
  public ApiResponse.Success<List<AnonymousFeedback>> page(HttpServletRequest request) {
    FeedbackService service = available();
    queryNames(request, List.of("reason", "from", "to", "status", "limit", "offset"));
    String rawReason = single(request, "reason");
    if (rawReason != null && rawReason.chars().anyMatch(Character::isISOControl)) throw query();
    String reason = rawReason == null ? "" : ReviewNotes.trim(rawReason);
    if (reason.length() > 200 || reason.chars().anyMatch(Character::isISOControl)) throw query();
    Instant from = time(single(request, "from"));
    Instant to = time(single(request, "to"));
    if (from != null && to != null && !from.isBefore(to)) throw query();
    String rawStatus = single(request, "status");
    Status status;
    try { status = rawStatus == null ? Status.OPEN : Status.valueOf(rawStatus); }
    catch (IllegalArgumentException error) { throw query(); }
    int limit = (int) number(single(request, "limit"), 20, 1, 100);
    long offset = number(single(request, "offset"), 0, 0, 9_007_199_254_740_991L);
    var page = service.page(new FeedbackFilter(reason, from, to, status), limit, offset);
    return ApiResponse.of(page.items(), new ApiResponse.Meta("DATABASE_RESULTS", Math.toIntExact(page.total()),
        limit, offset, Math.toIntExact(Math.ceilDiv(page.total(), limit))));
  }

  @PatchMapping("/{id}")
  public ApiResponse.Success<FeedbackResolutionResult> resolve(@PathVariable String id,
      @RequestBody(required = false) JsonNode body, @AuthenticationPrincipal Jwt principal) {
    return ApiResponse.of(available().resolve(id(id), body, CurrentUser.id(principal)));
  }

  private FeedbackService available() { return feedback.orElseThrow(ApiException::authNotConfigured); }

  private static Instant time(String value) {
    if (value == null) return null;
    if (value.length() > 100) throw query();
    try {
      OffsetDateTime date = OffsetDateTime.parse(value);
      // Four-digit positive years keep the HTTP timestamp compatible with PostgreSQL and the UI.
      if (date.getYear() < 1 || date.getYear() > 9999) throw query();
      return date.toInstant();
    } catch (DateTimeParseException error) { throw query(); }
  }

  private static UUID id(String value) {
    try {
      UUID id = UUID.fromString(value);
      if (id.toString().equalsIgnoreCase(value)) return id;
    } catch (IllegalArgumentException ignored) { }
    throw ApiException.notFound("Không tìm thấy phản hồi.");
  }
}
