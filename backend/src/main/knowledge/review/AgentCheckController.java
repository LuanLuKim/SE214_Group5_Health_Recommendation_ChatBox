package knowledge.review;

import static knowledge.review.ReviewQuery.*;

import com.fasterxml.jackson.databind.JsonNode;
import jakarta.servlet.http.HttpServletRequest;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import knowledge.review.ReviewContracts.AgentCheck;
import knowledge.review.ReviewContracts.AgentErrorCategory;
import knowledge.review.ReviewContracts.AgentVerdict;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import shared.web.ApiException;
import shared.web.ApiResponse;
import shared.web.CurrentUser;

/** UC-17 manual agent checks; the expert records a verdict on an answer they tried. No update or delete. */
@RestController
@RequestMapping("/api/v1/knowledge/agent-checks")
public class AgentCheckController {
  private final Optional<AgentCheckService> checks;
  public AgentCheckController(Optional<AgentCheckService> checks) { this.checks = checks; }

  @GetMapping
  public ApiResponse.Success<List<AgentCheck>> page(HttpServletRequest request) {
    AgentCheckService service = available();
    queryNames(request, List.of("verdict", "errorCategory", "from", "to", "limit", "offset"));
    AgentVerdict verdict = option(AgentVerdict.class, single(request, "verdict"));
    AgentErrorCategory category = option(AgentErrorCategory.class, single(request, "errorCategory"));
    Instant from = time(single(request, "from"));
    Instant to = time(single(request, "to"));
    if (from != null && to != null && !from.isBefore(to)) throw query();
    int limit = (int) number(single(request, "limit"), 20, 1, 100);
    long offset = number(single(request, "offset"), 0, 0, 9_007_199_254_740_991L);
    var page = service.page(verdict, category, from, to, limit, offset);
    return ApiResponse.of(page.items(), new ApiResponse.Meta("DATABASE_RESULTS", Math.toIntExact(page.total()),
        limit, offset, Math.toIntExact(Math.ceilDiv(page.total(), limit))));
  }

  @GetMapping("/{id}")
  public ApiResponse.Success<AgentCheck> find(@PathVariable String id) {
    return ApiResponse.of(available().find(id(id)));
  }

  @PostMapping
  @ResponseStatus(HttpStatus.CREATED)
  public ApiResponse.Success<AgentCheck> record(@RequestBody(required = false) JsonNode body,
      @AuthenticationPrincipal Jwt principal) {
    return ApiResponse.of(available().record(body, CurrentUser.id(principal)));
  }

  private AgentCheckService available() { return checks.orElseThrow(ApiException::authNotConfigured); }

  private static <E extends Enum<E>> E option(Class<E> type, String value) {
    if (value == null) return null;
    try { return Enum.valueOf(type, value); }
    catch (IllegalArgumentException error) { throw query(); }
  }

  private static UUID id(String value) {
    try {
      UUID id = UUID.fromString(value);
      if (id.toString().equalsIgnoreCase(value)) return id;
    } catch (IllegalArgumentException ignored) { }
    throw ApiException.notFound("Không tìm thấy lượt kiểm tra.");
  }
}
