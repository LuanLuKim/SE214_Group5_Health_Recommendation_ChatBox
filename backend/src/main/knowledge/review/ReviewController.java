package knowledge.review;

import com.fasterxml.jackson.databind.JsonNode;
import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import knowledge.review.ReviewContracts.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import shared.web.ApiException;
import shared.web.ApiResponse;
import shared.web.CurrentUser;

/** UC-17 review routes; Spring Security enforces CONTENT_REVIEW on list, detail and decisions. */
@RestController
@RequestMapping("/api/v1/knowledge/reviews")
public class ReviewController {
  private final Optional<ReviewService> reviews;
  public ReviewController(Optional<ReviewService> reviews) { this.reviews = reviews; }

  @GetMapping
  public ApiResponse.Success<List<QueueItem>> page(HttpServletRequest request) {
    ReviewService service = available();
    queryNames(request, List.of("subjectType", "limit", "offset"));
    ContentType type = type(single(request, "subjectType"), false);
    int limit = (int) number(single(request, "limit"), 20, 1, 100);
    long offset = number(single(request, "offset"), 0, 0, 9_007_199_254_740_991L);
    ReviewService.Page page = service.page(type, limit, offset);
    return ApiResponse.of(page.items(), new ApiResponse.Meta("DATABASE_RESULTS", Math.toIntExact(page.total()),
        limit, offset, Math.toIntExact(Math.ceilDiv(page.total(), limit))));
  }

  @GetMapping("/{id}")
  public ApiResponse.Success<Detail<?>> detail(@PathVariable String id, HttpServletRequest request) {
    ReviewService service = available();
    queryNames(request, List.of("subjectType"));
    return ApiResponse.of(service.detail(type(single(request, "subjectType"), true), id(id)));
  }

  @PostMapping("/{id}/decision")
  public ApiResponse.Success<DecisionResult> decide(@PathVariable String id,
      @RequestBody(required = false) JsonNode body, @AuthenticationPrincipal Jwt principal) {
    return ApiResponse.of(available().decide(id(id), body, CurrentUser.id(principal)));
  }

  private ReviewService available() { return reviews.orElseThrow(ApiException::authNotConfigured); }
  private static ContentType type(String value, boolean required) {
    if (value == null && !required) return null;
    try { return ContentType.valueOf(value == null ? "" : value); }
    catch (IllegalArgumentException error) { throw query(); }
  }
  private static UUID id(String value) {
    try {
      UUID id = UUID.fromString(value);
      if (id.toString().equalsIgnoreCase(value)) return id;
    } catch (IllegalArgumentException ignored) { }
    throw ApiException.notFound("Không tìm thấy nội dung đang chờ duyệt.");
  }
  private static void queryNames(HttpServletRequest request, List<String> allowed) {
    if (!allowed.containsAll(request.getParameterMap().keySet())) throw query();
  }
  private static String single(HttpServletRequest request, String name) {
    String[] values = request.getParameterValues(name);
    if (values == null) return null;
    if (values.length != 1) throw query();
    return values[0];
  }
  private static long number(String value, long defaultValue, long min, long max) {
    if (value == null) return defaultValue;
    if (value.matches("0|[1-9][0-9]{0,15}")) {
      long parsed = Long.parseLong(value);
      if (parsed >= min && parsed <= max) return parsed;
    }
    throw query();
  }
  private static ApiException query() { return ApiException.invalid("INVALID_QUERY", "Tham số tra cứu hàng đợi không hợp lệ."); }
}
