package knowledge.review;

import jakarta.servlet.http.HttpServletRequest;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.format.DateTimeParseException;
import java.util.List;
import shared.web.ApiException;

/** Shared strict query parsing for the review and feedback queues. */
final class ReviewQuery {
  private ReviewQuery() {}

  static void queryNames(HttpServletRequest request, List<String> allowed) {
    if (!allowed.containsAll(request.getParameterMap().keySet())) throw query();
  }

  static String single(HttpServletRequest request, String name) {
    String[] values = request.getParameterValues(name);
    if (values == null) return null;
    if (values.length != 1) throw query();
    return values[0];
  }

  static long number(String value, long defaultValue, long min, long max) {
    if (value == null) return defaultValue;
    if (value.matches("0|[1-9][0-9]{0,15}")) {
      long parsed = Long.parseLong(value);
      if (parsed >= min && parsed <= max) return parsed;
    }
    throw query();
  }

  static Instant time(String value) {
    if (value == null) return null;
    if (value.length() > 100) throw query();
    try {
      OffsetDateTime date = OffsetDateTime.parse(value);
      // Four-digit positive years keep the HTTP timestamp compatible with PostgreSQL and the UI.
      if (date.getYear() < 1 || date.getYear() > 9999) throw query();
      return date.toInstant();
    } catch (DateTimeParseException error) { throw query(); }
  }

  static ApiException query() { return ApiException.invalid("INVALID_QUERY", "Tham số tra cứu không hợp lệ."); }
}
