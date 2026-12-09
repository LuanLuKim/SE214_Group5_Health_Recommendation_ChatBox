package knowledge.review;

import chat.api.AnonymousFeedbackQuery;
import chat.api.AnonymousFeedbackQuery.FeedbackFilter;
import chat.api.AnonymousFeedbackQuery.FeedbackPage;
import chat.api.AnonymousFeedbackResolution;
import com.fasterxml.jackson.databind.JsonNode;
import java.util.List;
import java.util.UUID;
import knowledge.review.ReviewContracts.FeedbackResolutionResult;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import shared.web.ApiException;

/** M2 orchestration: anonymous M4 snapshots and the shared review audit, never direct M4 SQL. */
@Service
@Profile("postgres")
public class FeedbackService {
  private final AnonymousFeedbackQuery query;
  private final AnonymousFeedbackResolution resolution;
  private final ReviewEventRepository events;

  public FeedbackService(AnonymousFeedbackQuery query, AnonymousFeedbackResolution resolution,
      ReviewEventRepository events) {
    this.query = query;
    this.resolution = resolution;
    this.events = events;
  }

  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  public FeedbackPage page(FeedbackFilter filter, int limit, long offset) {
    return query.page(filter, limit, offset);
  }

  @Transactional
  public FeedbackResolutionResult resolve(UUID id, JsonNode body, UUID actor) {
    if (actor == null) throw ApiException.sessionInvalid();
    String note = note(body);
    var resolved = resolution.resolve(id, note);
    // Redaction can expand short addresses. Reject, never truncate an audit note or commit half a write.
    if (resolved.actionNote().length() > 3000) throw invalid();
    var event = events.recordFeedbackResolution(id, actor, resolved.actionNote());
    return new FeedbackResolutionResult(resolved.feedback(), event);
  }

  private static String note(JsonNode body) {
    if (body == null || !body.isObject() || !body.path("status").isTextual()
        || !"RESOLVED".equals(body.path("status").asText()) || !body.path("note").isTextual()) throw invalid();
    var fields = body.fieldNames();
    while (fields.hasNext()) {
      if (!List.of("status", "note").contains(fields.next())) throw invalid();
    }
    String note = ReviewNotes.trim(body.path("note").asText());
    if (note.isEmpty() || note.length() > 3000 || note.indexOf('\0') >= 0) throw invalid();
    return note;
  }

  private static ApiException invalid() {
    return ApiException.invalid("INVALID_FEEDBACK_RESOLUTION", "Ghi chú xử lý phản hồi không hợp lệ.");
  }
}
